import { expect, test } from '@playwright/test';

test('a category page lists its paid tools alphabetically with alternative counts', async ({
  page,
}) => {
  const response = await page.goto('/c/design');

  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Design');

  const rows = page.locator('[data-category-tool]');
  expect(await rows.count()).toBeGreaterThan(0);

  const names = await rows.getByRole('heading', { level: 3 }).allInnerTexts();
  expect(names).toEqual(
    [...names].sort((left, right) => left.localeCompare(right, 'en', { sensitivity: 'base' })),
  );

  for (const text of await rows.allInnerTexts()) {
    expect(text).toMatch(/\d+ alternatives?/);
  }
});

test('a category page links to sibling categories and back to the index', async ({ page }) => {
  await page.goto('/c/design');

  await expect(page.getByRole('link', { name: 'Back to the index' })).toHaveAttribute(
    'href',
    '/#catalog',
  );

  const siblings = page.getByRole('navigation', { name: 'Other categories' });
  const hrefs = await siblings
    .getByRole('link')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')));

  expect(hrefs.length).toBeGreaterThan(0);
  expect(hrefs).not.toContain('/c/design');
  expect(hrefs).toContain('/c/media');
  expect(new Set(hrefs).size).toBe(hrefs.length);

  await expect(siblings.getByRole('link', { name: /^Media/ })).toContainText('paid tools');
});

test('the home page links to every category page', async ({ page }) => {
  await page.goto('/');

  const section = page.locator('#categories');
  await expect(section.getByRole('link', { name: /^Design/ })).toHaveAttribute('href', '/c/design');
  await expect(section.getByRole('link', { name: /^Design/ })).toContainText('free tools');

  const hrefs = await section
    .getByRole('link')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')));

  expect(hrefs.length).toBeGreaterThan(0);

  for (const href of hrefs) {
    expect(href).toMatch(/^\/c\/[a-z-]+$/);
  }
});

test('each tool page links back to its category', async ({ page }) => {
  for (const path of ['/t/adobe-photoshop', '/t/gimp']) {
    await page.goto(path);
    await expect(page.getByRole('link', { name: 'Design' })).toHaveAttribute('href', '/c/design');
  }
});

for (const width of [360, 1440]) {
  test(`the category page renders without horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/c/design');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );

    expect(overflow).toBeLessThanOrEqual(0);
    await expect(page.getByRole('heading', { name: 'Paid tools' })).toBeVisible();
    await expect(page.locator('[data-category-tool]').first()).toBeVisible();
  });
}

test('an unknown category renders the 404 state', async ({ page }) => {
  const response = await page.goto('/c/not-a-category');

  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nothing at this address.');
});
