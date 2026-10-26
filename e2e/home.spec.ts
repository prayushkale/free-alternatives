import { expect, test } from '@playwright/test';

test('serves the home page and its catalog', async ({ page }) => {
  const response = await page.goto('/');

  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle('Free Alternatives');
  await expect(
    page.getByRole('heading', { level: 1, name: 'The free version already exists.' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Replacements, not trials.' }),
  ).toBeVisible();

  const catalogRows = page.locator('#catalog li');
  await expect(catalogRows.first()).toBeVisible();
  expect(await catalogRows.count()).toBeGreaterThan(0);
});
