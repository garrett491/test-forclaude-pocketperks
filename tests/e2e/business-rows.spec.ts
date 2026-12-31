import { test, expect, type Page } from '@playwright/test';
import pg from 'pg';
import { chooseTown, resetDatabase } from './helpers';

/**
 * Compact business rows: only on the homepage and /businesses, and only
 * below 640px. Everywhere else, and from 640px up, the full card shows.
 */
const db = new pg.Pool({ connectionString: 'postgres://postgres@127.0.0.1:5433/pp_e2e' });
const LONG = 'BUY ONE GET ONE 50% OFF ANY BURGER BASKET WITH FRIES';

test.beforeAll(async () => {
  await resetDatabase();
  await db.query(`update deals set headline = $1 where slug = 'five-off-oil'`, [LONG]);
});
test.afterAll(async () => { await db.end(); await resetDatabase(); });
test.beforeEach(async ({ context, baseURL }) => { await chooseTown(context, 'carrollton', baseURL!); });

const row = (page: Page, name: string) => page.locator('.biz-row', { hasText: name });

for (const width of [390, 360]) {
  test(`rows at ${width}px: one deal, a count, nothing cut off or scrolling sideways`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    for (const path of ['/', '/businesses']) {
      await page.goto(path);
      await expect(page.locator('.biz-card:visible'), path).toHaveCount(0);

      const pizza = row(page, 'Crossroads Pizza');
      await expect(pizza.getByText('Featured')).toBeVisible();
      await expect(pizza.locator('.biz-row-deal')).toHaveText('$10 off any large pizza');
      await expect(pizza.getByText('+2 more deals')).toBeVisible();
      await expect(pizza.getByRole('link')).toHaveCount(1);
      await expect(row(page, 'Tall Tales Books').getByText('+1 more deal', { exact: true })).toBeVisible();
      await expect(row(page, 'Tiny Logo Salon').getByText(/more deal/)).toHaveCount(0);
      await expect(row(page, 'No Deals Hardware').getByText('No deals right now')).toBeVisible();

      const logo = (await pizza.locator('.biz-row-logo').boundingBox())!;
      expect([logo.width, logo.height]).toEqual([100, 100]);
      const cut = await page.locator('.biz-row-text > *').evaluateAll((els) =>
        els.filter((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1).map((e) => e.textContent));
      expect(cut, path).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
    }
  });
}

test('rows keep the order of the cards, and the category filter', async ({ page }) => {
  for (const path of ['/', '/businesses', '/businesses?category=food-drink']) {
    await page.goto(path);
    const names = (sel: string) => page.locator(sel).allTextContents().then((t) => t.map((s) => s.trim()));
    const rows = await names('.biz-row-name');
    expect(rows.length, path).toBeGreaterThan(0);
    expect(rows, path).toEqual(await names('.biz-card .biz-name'));
  }
});

test('rows start below 640px, and other pages keep the full card', async ({ page }) => {
  await page.setViewportSize({ width: 639, height: 900 });
  await page.goto('/businesses');
  await expect(page.locator('.biz-row:visible')).not.toHaveCount(0);
  await page.setViewportSize({ width: 640, height: 900 });
  await expect(page.locator('.biz-row:visible')).toHaveCount(0);
  await expect(page.locator('.biz-card:visible')).not.toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ['/carrollton', '/deals', '/b/tall-tales-books']) {
    await page.goto(path);
    await expect(page.locator('.biz-row:visible'), path).toHaveCount(0);
    await expect(page.locator('.biz-card:visible'), path).not.toHaveCount(0);
  }
});

test('live search keeps rows on Businesses and cards on Deals', async ({ page }) => {
  await page.goto('/businesses');
  await page.locator('[data-server-search]').fill('pizza');
  await expect(page.locator('[data-result-count]')).toContainText('for “pizza”');
  await expect(row(page, 'Crossroads Pizza')).toBeVisible();
  await expect(page.locator('.biz-card:visible')).toHaveCount(0);

  await page.goto('/deals');
  await page.locator('[data-server-search]').fill('pizza');
  await expect(page.locator('[data-result-count]')).toContainText('for “pizza”');
  await expect(page.locator('#deal-results .biz-card:visible')).toHaveCount(1);
  await expect(page.locator('.biz-row:visible')).toHaveCount(0);
});

test('a view is counted for the deal on the row, not for the ones behind it', async ({ page }) => {
  const views: string[] = [];
  await page.route('**/api/track', async (route) => {
    const body = JSON.parse(route.request().postDataBuffer()?.toString() || '{}');
    if (body.event_type === 'deal_view') views.push(body.deal_id);
    await route.fulfill({ status: 204 });
  });
  await page.goto('/businesses');
  await row(page, 'Crossroads Pizza').scrollIntoViewIfNeeded();
  const id = (n: number) => `c0000000-0000-0000-0000-00000000000${n}`;
  await expect.poll(() => views).toContain(id(1));
  expect(views).not.toContain(id(2));
  expect(views).not.toContain(id(3));
  expect(new Set(views).size).toBe(views.length);
});

test('the row shows the logo, and the business photo when there is no logo', async ({ page }) => {
  const img = row(page, 'Crossroads Pizza').locator('.biz-row-logo img');
  await page.goto('/businesses');
  await expect(img).toHaveAttribute('src', /logo-very-wide/);
  await db.query(`update merchants set logo_media_id = null where slug = 'crossroads-pizza'`);
  await page.goto('/businesses');
  await expect(img).toHaveAttribute('src', /photo-landscape/);
  await expect(img).toBeVisible();
});
