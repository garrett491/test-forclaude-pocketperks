import { test, expect, type Locator, type Page } from '@playwright/test';
import pg from 'pg';
import { chooseTown, resetDatabase } from './helpers';

/**
 * Deal cards everywhere: the headline and a description cut to two lines,
 * no fine print, and a small "Terms apply" link only when the deal has
 * terms or limits. The deal page itself still shows everything.
 */
const db = new pg.Pool({ connectionString: 'postgres://postgres@127.0.0.1:5433/pp_e2e' });
const LONG = 'Any large specialty or build-your-own pizza, with as many toppings as you like, '
  + 'for dine-in, carry-out or delivery anywhere in town, every day of the week, all year round.';
const LIMITS = 'Dine-in only · One per visit';

test.describe.configure({ mode: 'serial' });

let original: { description: string | null; restrictions: string | null }[] = [];
test.beforeAll(async () => {
  await resetDatabase();
  original = (await db.query(`select description, restrictions from deals where slug in ('ten-off-large', 'tuesday-bogo') order by slug`)).rows;
  await db.query(`update deals set description = $1 where slug = 'ten-off-large'`, [LONG]);
  await db.query(`update deals set restrictions = $1 where slug = 'tuesday-bogo'`, [LIMITS]);
  await fetch('http://127.0.0.1:54321/__control/reload');
});
test.afterAll(async () => {
  await db.query(`update deals set description = $1 where slug = 'ten-off-large'`, [original[0].description]);
  await db.query(`update deals set restrictions = $1 where slug = 'tuesday-bogo'`, [original[1].restrictions]);
  await fetch('http://127.0.0.1:54321/__control/reload');
  await db.end();
});
test.beforeEach(async ({ context, baseURL }) => { await chooseTown(context, 'carrollton', baseURL!); });

const SIZES = [{ width: 412, height: 915 }, { width: 1280, height: 900 }];

/** Two lines at most: the rest of the text is cut (with an ellipsis). */
async function expectClamped(desc: Locator) {
  const box = await desc.evaluate((el) => ({
    h: el.clientHeight, full: el.scrollHeight, line: parseFloat(getComputedStyle(el).lineHeight),
  }));
  expect(box.full).toBeGreaterThan(box.h);
  expect(box.h).toBeLessThanOrEqual(Math.ceil(box.line * 2) + 1);
}

async function checkPizzaCard(page: Page, where: string) {
  const card = page.locator('.biz-card').filter({ has: page.getByRole('heading', { name: 'Crossroads Pizza', exact: true }) }).first();
  await expect(card, where).toBeVisible();
  const big = card.locator('.coupon:has-text("$10 off any large pizza")');
  const bogo = card.locator('.coupon:has-text("Tuesday")');
  const bread = card.locator('.coupon:has-text("garlic bread")');
  await expect(big.locator('.coupon-desc'), where).toHaveCount(1);
  await expect(big.getByRole('link', { name: 'Terms apply' }), where).toHaveAttribute('href', '/b/crossroads-pizza/ten-off-large');
  await expect(bogo.getByRole('link', { name: 'Terms apply' }), where).toHaveAttribute('href', '/b/crossroads-pizza/tuesday-bogo');
  await expect(bogo, where).not.toContainText(LIMITS);
  // No description and no terms: the title alone, nothing empty.
  await expect(bread.locator('.coupon-desc'), where).toHaveCount(0);
  await expect(bread.getByRole('link', { name: 'Terms apply' }), where).toHaveCount(0);
  await expectClamped(big.locator('.coupon-desc'));
}

for (const size of SIZES) {
  test(`business cards at ${size.width}px: description on every coupon, no fine print, "Terms apply" only with terms`, async ({ page }) => {
    await page.setViewportSize(size);
    // Town page, Deals and "More local businesses" on a business page; from
    // 640px also the homepage and Businesses (compact rows below that).
    const paths = ['/carrollton', '/deals', '/b/tall-tales-books', ...(size.width >= 640 ? ['/', '/businesses'] : [])];
    for (const path of paths) {
      await page.goto(path);
      await checkPizzaCard(page, path);
    }
    // Live search swaps in the same cards.
    await page.goto('/deals');
    await page.getByRole('searchbox', { name: 'Search deals' }).fill('pizza');
    await expect(page.locator('[data-result-count]')).toContainText('for “pizza”');
    await checkPizzaCard(page, 'live search');

    // The small link opens the deal itself, not the business page.
    await page.goto('/deals');
    await page.locator('.coupon:has-text("Tuesday")').getByRole('link', { name: 'Terms apply' }).first().click();
    await expect(page).toHaveURL(/\/b\/crossroads-pizza\/tuesday-bogo$/);
    await expect(page.getByText(LIMITS)).toBeVisible();
  });

  test(`deal cards at ${size.width}px: same rules on a business page and under a deal`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('/b/crossroads-pizza');
    const big = page.locator('.deal-card:has-text("$10 off any large pizza")');
    const bread = page.locator('.deal-card:has-text("garlic bread")');
    await expect(big.getByRole('link', { name: 'Terms apply' })).toHaveAttribute('href', '/b/crossroads-pizza/ten-off-large');
    await expect(page.locator('.deal-card .limits')).toHaveCount(0);
    await expect(page.locator('.deal-card')).not.toContainText([LIMITS]);
    await expect(bread.locator('.desc')).toHaveCount(0);
    await expect(bread.getByRole('link', { name: 'Terms apply' })).toHaveCount(0);
    await expectClamped(big.locator('.desc'));

    // "More from" on a deal page uses the same card; the deal itself keeps everything.
    await page.goto('/b/crossroads-pizza/tuesday-bogo');
    await expect(page.locator('.deal-card:has-text("$10 off any large pizza") .desc')).toHaveCount(1);
    await expect(page.locator('.limits')).toHaveText(LIMITS);
    await page.goto('/b/crossroads-pizza/ten-off-large');
    await expect(page.getByText(LONG)).toBeVisible();
    await expect(page.locator('details.terms')).toHaveCount(1);
  });
}
