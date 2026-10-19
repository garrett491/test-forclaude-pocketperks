import { test, expect, type Page } from '@playwright/test';
import pg from 'pg';
import { resetDatabase } from './helpers';

/**
 * Design, Plans & pricing and Pages: save in the admin, then see the change
 * on the public site. These are the three editors whose saves have to show
 * up somewhere other than the admin itself.
 */
const db = new pg.Pool({ connectionString: 'postgres://postgres@127.0.0.1:5433/pp_e2e' });
const one = async (sql: string) => (await db.query(sql)).rows[0];

test.beforeAll(async () => { await resetDatabase(); });
test.afterAll(async () => { await db.end(); });

async function signIn(page: Page) {
  await page.goto('/admin/login');
  await page.getByLabel('Email address').fill('owner@example.com');
  await page.getByLabel('Password').fill('correct-horse-battery');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

test('Design: a saved colour, size and spacing show on the site, and Reset puts it back', async ({ page, browser, baseURL }) => {
  const visitor = await (await browser.newContext({ baseURL })).newPage();
  await visitor.goto('/privacy');
  const before = await visitor.evaluate(() => getComputedStyle(document.body).backgroundColor);

  await signIn(page);
  await page.goto('/admin/design');
  await page.locator('input[name="page_bg"][value="beige-200"]').check({ force: true });
  await page.locator('#text_scale').fill('110');
  await page.selectOption('#density', 'roomy');
  await page.getByRole('button', { name: 'Save design' }).click();
  await expect(page.getByRole('status')).toContainText('Saved');

  await visitor.goto('/privacy');
  const after = await visitor.evaluate(() => ({
    bg: getComputedStyle(document.body).backgroundColor,
    text: getComputedStyle(document.documentElement).getPropertyValue('--pp-text-base').trim(),
    space: getComputedStyle(document.documentElement).getPropertyValue('--pp-space-4').trim(),
  }));
  expect(after.bg).not.toBe(before);
  expect(after.text).toBe('1.100rem');
  expect(after.space).toBe('1.180rem');

  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Reset to brand defaults' }).click();
  await expect(page.getByRole('status')).toContainText('original');
  await visitor.goto('/privacy');
  expect(await visitor.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(before);
  await visitor.close();
});

test('Plans & pricing: prices, wording, promotion and limits change the page and the rules', async ({ page }) => {
  await signIn(page);
  await page.goto('/admin/plans');
  await page.getByLabel('Headline').fill('Grow with Pocket Perks');
  await page.getByLabel('Promotion text').fill('First month free for new businesses.');
  await page.locator('#premium-price').fill('$99');
  await page.locator('#premium-photos').fill('25');
  await page.locator('#standard-features').fill('Business profile page\nListed in search');
  await page.getByRole('button', { name: 'Save plans & pricing' }).click();
  await expect(page.getByRole('status')).toContainText('Saved');
  await page.reload();
  await expect(page.locator('#premium-photos')).toHaveValue('25');

  await page.goto('/for-business');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Grow with Pocket Perks');
  await expect(page.getByText('First month free for new businesses.')).toBeVisible();
  const premium = page.locator('.plan:has(h2:text-is("Premium"))');
  await expect(premium).toContainText('$99');
  await expect(premium).toContainText('25 photos in your page’s gallery');
  await expect(page.locator('.plan:has(h2:text-is("Standard"))').locator('li')).toHaveText([
    'Up to 2 live deals at a time', '1 photo in your page’s gallery', 'Business profile page', 'Listed in search',
  ]);
  expect((await one(`select public.gallery_limit_for_tier('premium') as n`)).n).toBe(25);

  // A limit that is not a whole number is refused, and nothing is saved.
  await page.goto('/admin/plans');
  await page.locator('#pro-deals').evaluate((el: HTMLInputElement) => { el.type = 'text'; el.value = 'lots'; });
  await page.getByRole('button', { name: 'Save plans & pricing' }).click();
  await expect(page.getByRole('alert')).toContainText('whole number');
  expect((await one(`select public.deal_limit_for_tier('pro') as n`)).n).toBe(3);
});

test('Pages: edited text replaces the page, dated today; an empty box restores the original', async ({ page }) => {
  await signIn(page);
  await page.goto('/admin/pages');
  const box = page.getByLabel('Terms of use text');
  await box.fill('## New heading\nFirst paragraph with **bold** and help@example.com.\n\n- one\n- two\n\n<script>alert(1)</script>');
  await page.getByRole('button', { name: 'Save Terms of use' }).click();
  await expect(page.getByRole('status')).toContainText('Terms of use saved');

  await page.goto('/terms');
  await expect(page.getByRole('heading', { name: 'New heading' })).toBeVisible();
  await expect(page.locator('.edited strong')).toHaveText('bold');
  await expect(page.locator('.edited a[href="mailto:help@example.com"]')).toBeVisible();
  await expect(page.locator('.edited li')).toHaveText(['one', 'two']);
  await expect(page.getByText('<script>alert(1)</script>')).toBeVisible();
  const month = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'America/New_York' });
  await expect(page.getByText(`Last updated ${month}.`)).toBeVisible();

  await page.goto('/admin/pages');
  await page.getByLabel('Terms of use text').fill('');
  await page.getByRole('button', { name: 'Save Terms of use' }).click();
  await expect(page.getByRole('status')).toContainText('original wording');
  await page.goto('/terms');
  await expect(page.getByRole('heading', { name: 'Deals are offered by the businesses' })).toBeVisible();
});
