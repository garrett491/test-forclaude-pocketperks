import { test, expect, type Page } from '@playwright/test';
import pg from 'pg';
import { resetDatabase } from './helpers';

/**
 * Adding a category from the business form: saved and selected straight
 * away, nothing typed is lost, duplicates are refused, and Enter in the
 * other boxes still saves the business as before.
 */
const db = new pg.Pool({ connectionString: 'postgres://postgres@127.0.0.1:5433/pp_e2e' });

test.describe.configure({ mode: 'serial' });
test.beforeAll(async () => { await resetDatabase(); });
test.afterAll(async () => { await db.end(); await resetDatabase(); });

async function signIn(page: Page) {
  await page.goto('/admin/login');
  await page.getByLabel('Email address').fill('owner@example.com');
  await page.getByLabel('Password').fill('correct-horse-battery');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

test('a new category is added and selected without losing what was typed', async ({ page }) => {
  await signIn(page);
  await page.goto('/admin/merchants/new');
  await page.getByLabel('Business name').fill('Happy Tails Grooming');
  await page.getByLabel('Phone').fill('(330) 555-0199');

  await page.getByLabel(/Add a category/).fill('Pet Care');
  await page.getByRole('button', { name: 'Add category' }).click();
  await expect(page.locator('.form-success')).toContainText('Category “Pet Care” added and selected');
  await expect(page.locator('#category_id option:checked')).toHaveText('Pet Care');
  await expect(page.getByLabel('Business name')).toHaveValue('Happy Tails Grooming');
  await expect(page.getByLabel('Phone')).toHaveValue('(330) 555-0199');
  expect((await db.query(`select slug from categories where name = 'Pet Care'`)).rows[0].slug).toBe('pet-care');

  // The same name in other letters is refused, and nothing is added.
  await page.getByLabel(/Add a category/).fill('pet care');
  await page.getByRole('button', { name: 'Add category' }).click();
  await expect(page.getByRole('alert')).toContainText('already a category called “Pet Care”');
  expect((await db.query(`select count(*)::int as n from categories where slug = 'pet-care'`)).rows[0].n).toBe(1);
  await page.getByLabel(/Add a category/).fill('');

  // Then the business saves with the new category.
  await page.getByLabel(/Home town|Town/).selectOption({ label: 'Carrollton, OH' });
  await page.getByRole('button', { name: 'Create business' }).click();
  await expect(page.locator('.form-success')).toContainText('Business created');
  const row = (await db.query(`
    select c.name from merchants m join categories c on c.id = m.category_id where m.name = 'Happy Tails Grooming'`)).rows[0];
  expect(row.name).toBe('Pet Care');
});

test('pressing Enter in a box still saves the business', async ({ page }) => {
  await signIn(page);
  await page.goto('/admin/merchants/b0000000-0000-0000-0000-000000000002');
  await page.getByLabel('Tagline').fill('Used and new books, by the armful');
  await page.getByLabel('Tagline').press('Enter');
  await expect(page.locator('.form-success')).toContainText('Saved');
  expect((await db.query(`select tagline from merchants where id = 'b0000000-0000-0000-0000-000000000002'`)).rows[0].tagline)
    .toBe('Used and new books, by the armful');
});
