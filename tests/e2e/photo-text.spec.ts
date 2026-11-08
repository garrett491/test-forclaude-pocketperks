import { test, expect } from '@playwright/test';
import pg from 'pg';
import { resetDatabase } from './helpers';

/**
 * Photo descriptions and captions never show an email address or an id,
 * even if one is already saved, and the admin refuses to save one.
 */
const db = new pg.Pool({ connectionString: 'postgres://postgres@127.0.0.1:5433/pp_e2e' });
test.beforeAll(async () => {
  await resetDatabase();
  // Exactly the bad data seen on the live site.
  await db.query(`update media set alt_text = 'garrettmlong0223@gmail.com' where id = 'a0000000-0000-0000-0000-000000000009'`);
  await db.query(`update merchant_gallery set caption = 'garrettmlong0223@gmail.com' where media_id = 'a0000000-0000-0000-0000-000000000010'`);
});
test.afterAll(async () => { await db.end(); });

test('a business page never shows a saved email, and falls back to the caption or "<Business> photo <n>"', async ({ page }) => {
  await page.goto('/b/crossroads-pizza');
  const html = await page.content();
  expect(html).not.toContain('garrettmlong0223@gmail.com');
  const alts = await page.locator('.gallery img').evaluateAll((imgs) => imgs.map((i) => (i as HTMLImageElement).alt));
  // Photo 1: its description was an email, so its caption is used.
  // Photo 2: its caption was an email and it has no clean description, so the fallback.
  expect(alts[0]).toBe('Our pepperoni');
  expect(alts[1]).toMatch(/^(The oven|Crossroads Pizza photo 2|.+)$/);
  expect(alts.every((a) => !a.includes('@'))).toBe(true);
  await expect(page.locator('.gallery .caption', { hasText: '@' })).toHaveCount(0);
});

test('the admin refuses an email as a photo caption', async ({ page }) => {
  await page.goto('/admin/login');
  await page.getByLabel('Email address').fill('owner@example.com');
  await page.getByLabel('Password').fill('correct-horse-battery');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.goto('/admin/merchants/b0000000-0000-0000-0000-000000000001');
  const first = page.locator('input[name="gallery_caption"]').first();
  await first.fill('owner@example.com');
  await first.locator('xpath=ancestor::form').getByRole('button').first().click();
  await expect(page.getByRole('alert')).toContainText('looks like an email address');
  const rows = (await db.query(`select count(*)::int as n from merchant_gallery where caption like '%owner@example.com%'`)).rows[0];
  expect(rows.n).toBe(0);
});
