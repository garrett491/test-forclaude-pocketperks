import { test, expect, type Page } from '@playwright/test';
import pg from 'pg';
import { chooseTown, resetDatabase } from './helpers';

/**
 * Online-only businesses: listed in every town after the local ones, with
 * "Always open · Online" and a website button instead of an address, map
 * and hours. Only the admin can switch it on. The carousel is unchanged.
 */
const db = new pg.Pool({ connectionString: 'postgres://postgres@127.0.0.1:5433/pp_e2e' });
const NAME = 'Sunrise Soap Co';

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  await resetDatabase();
  // Home town Malvern, Premium, featured and in the carousel: none of that
  // may move it ahead of a town's local businesses, or into another
  // town's carousel.
  await db.query(`
    insert into public.merchants (id, name, slug, category_id, town_id, website_url, tier, is_featured,
                                  display_priority, status, show_in_carousel, is_online)
    values ('b0000000-0000-0000-0000-0000000000aa', $1, 'sunrise-soap-co',
            (select id from public.categories where slug = 'shopping'),
            (select id from public.towns where slug = 'malvern'),
            'https://example.com/sunrise', 'premium', true, 99, 'active', true, true)`, [NAME]);
  await db.query(`
    insert into public.deals (id, merchant_id, slug, headline, description, coupon_code, ends_at, status, deal_type)
    values ('c0000000-0000-0000-0000-0000000000aa', 'b0000000-0000-0000-0000-0000000000aa', 'first-order',
            '15% off your first order', 'Handmade soaps, shipped anywhere.', 'SUNRISE15',
            now() + interval '30 days', 'active', 'percent_off')`);
  await fetch('http://127.0.0.1:54321/__control/reload');
});
test.afterAll(async () => { await db.end(); await resetDatabase(); });

async function signIn(page: Page) {
  await page.goto('/admin/login');
  await page.getByLabel('Email address').fill('owner@example.com');
  await page.getByLabel('Password').fill('correct-horse-battery');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

/** Names of the business cards that carry deals, in page order. */
const cardNames = (page: Page) =>
  page.locator('.biz-card:has(.coupons) .biz-name').allTextContents().then((n) => n.map((s) => s.trim()));

test('shows in every town, after the local businesses, labelled Online', async ({ page, context, baseURL }) => {
  for (const town of ['carrollton', 'malvern']) {
    await context.clearCookies();
    await chooseTown(context, town, baseURL!);
    for (const path of ['/', '/deals']) {
      await page.goto(path);
      const names = await cardNames(page);
      expect(names, `${town} ${path}`).toContain(NAME);
      expect(names.at(-1), `${town} ${path}: online comes last`).toBe(NAME);
    }
  }

  await context.clearCookies();
  await chooseTown(context, 'carrollton', baseURL!);
  await page.goto('/deals');
  const card = page.locator('.biz-card').filter({ has: page.getByRole('heading', { name: NAME, exact: true }) });
  await expect(card.locator('.biz-status')).toHaveText('Online');

  // A town's own page, the business list and live search include it too.
  await page.goto('/carrollton');
  expect(await cardNames(page)).toContain(NAME);
  await page.goto('/businesses');
  await expect(page.locator('.biz-card').filter({ has: page.getByRole('heading', { name: NAME, exact: true }) })).toHaveCount(1);
  await page.goto('/deals');
  await page.getByRole('searchbox', { name: 'Search deals' }).fill('soap');
  await expect(page.locator('#deal-results .biz-card', { hasText: NAME })).toBeVisible();

  // The carousel is unchanged: a Malvern business stays out of Carrollton's.
  await page.goto('/');
  await expect(page.locator('.carousel', { hasText: NAME })).toHaveCount(0);
});

test('its page says Always open · Online, with a website button and no address or map', async ({ page }) => {
  await page.goto('/b/sunrise-soap-co');
  await expect(page.locator('.status')).toHaveText('Always open · Online');
  await expect(page.locator('.actions').getByRole('link', { name: /Visit website/ })).toHaveClass(/btn-primary/);
  await expect(page.getByRole('link', { name: /Get directions/ })).toHaveCount(0);
  await expect(page.locator('dt', { hasText: 'Address' })).toHaveCount(0);
  const types = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(types.join(' ')).toContain('"@type":"OnlineStore"');

  await page.goto('/b/sunrise-soap-co/first-order');
  await expect(page.getByText('Use this code at checkout')).toBeVisible();
  await expect(page.locator('.redeem').getByRole('link', { name: /Get directions/ })).toHaveCount(0);
});

test('only the admin switch controls it, and it needs a website', async ({ page, context, baseURL }) => {
  await signIn(page);
  await page.goto('/admin/merchants/b0000000-0000-0000-0000-0000000000aa');
  await expect(page.getByLabel('Home town')).toBeVisible();
  const toggle = page.getByLabel(/Online only/);
  await expect(toggle).toBeChecked();
  // With the switch on, the address and hours sections are hidden.
  await expect(page.locator('legend', { hasText: 'Opening hours' })).toBeHidden();

  await page.getByLabel('Website').fill('');
  await page.getByRole('button', { name: /^Save/ }).first().click();
  await expect(page.getByRole('alert')).toContainText('needs its website');

  await page.getByLabel('Website').fill('https://example.com/sunrise');
  await page.getByLabel(/Online only/).uncheck();
  await page.getByRole('button', { name: /^Save/ }).first().click();
  await expect(page.locator('.form-success')).toContainText('Saved');
  expect((await db.query(`select is_online from merchants where slug = 'sunrise-soap-co'`)).rows[0].is_online).toBe(false);

  // Switched off, it is back to its home town only.
  const visitor = await context.browser()!.newContext({ baseURL });
  await chooseTown(visitor, 'carrollton', baseURL!);
  const pub = await visitor.newPage();
  await pub.goto('/deals');
  expect(await cardNames(pub)).not.toContain(NAME);
  await visitor.close();
});
