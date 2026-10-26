import { expect, test } from '@playwright/test';

test('serves the home page and its catalog', async ({ page }) => {
  const response = await page.goto('/');

  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle('Free Alternatives');
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'Find free, open-source alternatives to paid software.',
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Replacements, not trials.' }),
  ).toBeVisible();

  const catalogRows = page.locator('#catalog li');
  await expect(catalogRows.first()).toBeVisible();
  expect(await catalogRows.count()).toBeGreaterThan(0);
});

test('keeps the search field in the first viewport on phone and desktop', async ({ page }) => {
  for (const viewport of [
    { width: 360, height: 640 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/');

    const search = page.getByRole('combobox', { name: 'Search tools' });
    await expect(search).toBeVisible();

    const box = await search.boundingBox();
    expect(box, `${viewport.width}px search field should have a box`).not.toBeNull();

    if (box) {
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    }
  }
});

test('suggests tools by name and by the paid product they replace', async ({ page }) => {
  await page.goto('/');

  const search = page.getByRole('combobox', { name: 'Search tools' });

  await search.fill('photoshop');
  await expect(page.getByRole('option', { name: /GIMP/ })).toBeVisible();

  await search.fill('figma');
  await expect(page.getByRole('option', { name: /Penpot/ })).toBeVisible();
});

test('shows at most eight suggestions and selects one with the arrow keys and Enter', async ({
  page,
}) => {
  await page.goto('/');

  const search = page.getByRole('combobox', { name: 'Search tools' });
  await search.fill('e');

  const options = page.getByRole('option');
  const count = await options.count();

  expect(count).toBeGreaterThan(0);
  expect(count).toBeLessThanOrEqual(8);

  await search.press('ArrowDown');
  await expect(options.first()).toHaveAttribute('aria-selected', 'true');

  await search.press('ArrowDown');
  await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');

  const selectedHref = await options.nth(1).getAttribute('href');
  expect(selectedHref).toMatch(/^\/t\/[a-z0-9-]+$/);

  await search.press('Enter');
  await expect(page).toHaveURL(new RegExp(`${selectedHref}/?$`));
});

test('closes suggestions with Escape and returns focus to the input', async ({ page }) => {
  await page.goto('/');

  const search = page.getByRole('combobox', { name: 'Search tools' });
  await search.fill('design');

  const listbox = page.getByRole('listbox', { name: 'Tool suggestions' });
  await expect(listbox).toBeVisible();

  await search.press('Escape');

  await expect(listbox).toBeHidden();
  await expect(search).toBeFocused();
});

test('shows popular tools and categories, and opens suggestions without shifting the page', async ({
  page,
}) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Popular searches' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Popular tools' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Browse by category' })).toBeVisible();

  await expect(page.getByRole('link', { name: /GIMP replaces Adobe Photoshop/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /^design/ })).toBeVisible();

  const catalog = page.locator('#catalog');
  const before = await catalog.boundingBox();
  expect(before).not.toBeNull();

  await page.getByRole('combobox', { name: 'Search tools' }).fill('design');
  await expect(page.getByRole('listbox', { name: 'Tool suggestions' })).toBeVisible();

  const after = await catalog.boundingBox();
  expect(after?.y).toBe(before?.y);
});

test('shows a no-results state for an unmatched query', async ({ page }) => {
  await page.goto('/');

  const search = page.getByRole('combobox', { name: 'Search tools' });
  await search.fill('zzzz-no-match');

  await expect(page.getByText(/No tools match/)).toBeVisible();
  await expect(page.getByRole('listbox', { name: 'Tool suggestions' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Clear search' }).click();

  await expect(search).toHaveValue('');
  await expect(search).toBeFocused();
});
