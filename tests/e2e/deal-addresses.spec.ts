import { test, expect, type Page } from '@playwright/test';
import { resetDatabase } from './helpers';

/**
 * A deal's web address can be changed in the admin, and the old address
 * keeps working with a permanent redirect.
 */
test.beforeAll(async () => { await resetDatabase(); });

async function signIn(page: Page) {
  await page.goto('/admin/login');
  await page.getByLabel('Email address').fill('owner@example.com');
  await page.getByLabel('Password').fill('correct-horse-battery');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

test('changing a deal’s web address redirects the old one (301), and bad addresses are refused', async ({ page, request }) => {
  const before = await request.get('/b/crossroads-pizza/ten-off-large', { maxRedirects: 0 });
  expect(before.status()).toBe(200);

  await signIn(page);
  await page.goto('/b/crossroads-pizza/ten-off-large');
  await page.goto('/admin/deals');
  await page.getByRole('link', { name: '$10 off any large pizza' }).first().click();
  await expect(page.getByLabel('Web address')).toHaveValue('ten-off-large');

  // Typed with spaces and capitals: tidied into a proper address.
  await page.getByLabel('Web address').fill('Ten Dollars Off Large');
  await page.getByRole('button', { name: /^Save/ }).first().click();
  await expect(page.locator('.form-success')).toContainText('Saved');
  await expect(page.getByLabel('Web address')).toHaveValue('ten-dollars-off-large');

  const old = await request.get('/b/crossroads-pizza/ten-off-large', { maxRedirects: 0 });
  expect(old.status()).toBe(301);
  expect(old.headers()['location']).toBe('/b/crossroads-pizza/ten-dollars-off-large');
  const now = await request.get('/b/crossroads-pizza/ten-dollars-off-large', { maxRedirects: 0 });
  expect(now.status()).toBe(200);

  // Back to one made from the headline; both earlier addresses still redirect.
  await page.getByLabel('Make it from the headline when I save').check();
  await page.getByRole('button', { name: /^Save/ }).first().click();
  await expect(page.locator('.form-success')).toContainText('Saved');
  await expect(page.getByLabel('Web address')).toHaveValue('10-off-any-large-pizza');
  for (const path of ['/b/crossroads-pizza/ten-off-large', '/b/crossroads-pizza/ten-dollars-off-large']) {
    const r = await request.get(path, { maxRedirects: 0 });
    expect(r.status(), path).toBe(301);
    expect(r.headers()['location']).toBe('/b/crossroads-pizza/10-off-any-large-pizza');
  }

  // An address another deal of the same business already uses is refused.
  await page.getByLabel('Web address').fill('free-garlic-bread');
  await page.getByRole('button', { name: /^Save/ }).first().click();
  await expect(page.getByRole('alert')).toContainText('already uses that web address');

  // Addresses that never existed are still a plain "not found".
  const missing = await request.get('/b/crossroads-pizza/no-such-deal', { maxRedirects: 0 });
  expect(missing.status()).toBe(404);
});
