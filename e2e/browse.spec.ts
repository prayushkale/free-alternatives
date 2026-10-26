import { expect, test, type Page } from '@playwright/test';

const photoshop = '/t/adobe-photoshop';
const illustrator = '/t/adobe-illustrator';

function cardNames(page: Page): Promise<string[]> {
  return page.locator('[data-score] h3').allTextContents();
}

test('a card expands to its five factor scores and weights', async ({ page }) => {
  await page.goto(photoshop);

  const card = page.locator('[data-score]').first();
  const summary = card.getByText('Why this rank');
  const table = card.getByRole('table', { name: /Score breakdown/ });

  await expect(summary).toBeVisible();
  await expect(table).toBeHidden();

  await summary.click();

  await expect(table).toBeVisible();
  await expect(table.getByRole('columnheader')).toHaveText(['Factor', 'Points', 'Weight']);

  const factors = table.getByRole('rowheader');

  await expect(factors).toHaveCount(5);
  await expect(factors.nth(0)).toContainText('Licence openness');
  await expect(factors.nth(1)).toContainText('Repository activity');
  await expect(factors.nth(2)).toContainText('Popularity');
  await expect(factors.nth(3)).toContainText('Feature coverage');
  await expect(factors.nth(4)).toContainText('Cost');

  const weights = table.locator('tbody td:nth-child(3)');

  await expect(weights).toHaveCount(5);
  for (const text of await weights.allTextContents()) {
    expect(text).toMatch(/^\d+(\.\d)?%$/);
  }
});

test('overall score is the default sort and changing the sort reorders the list', async ({
  page,
}) => {
  await page.goto(illustrator);

  const sort = page.getByRole('combobox', { name: 'Sort alternatives by' });

  await expect(sort).toHaveValue('overall');
  await expect.poll(() => cardNames(page)).toEqual(['Penpot', 'Graphite', 'Inkscape']);

  await sort.selectOption('license');

  await expect(page).toHaveURL(/[?&]sort=license/);
  await expect.poll(() => cardNames(page)).toEqual(['Graphite', 'Inkscape', 'Penpot']);

  await page.reload();

  await expect(sort).toHaveValue('license');
  await expect.poll(() => cardNames(page)).toEqual(['Graphite', 'Inkscape', 'Penpot']);
});

test('filters combine with AND, appear in the URL, and survive a reload', async ({ page }) => {
  await page.goto(photoshop);

  const platforms = page.getByRole('group', { name: 'Platform' });
  const pricing = page.getByRole('group', { name: 'Pricing model' });

  await platforms.getByRole('checkbox', { name: 'web' }).check();

  await expect(page).toHaveURL(/[?&]platform=web/);
  await expect.poll(() => cardNames(page)).toEqual(['Photopea']);
  await expect(page.getByText('Showing 1 of 3')).toBeVisible();

  await pricing.getByRole('checkbox', { name: 'Freemium' }).check();

  await expect(page).toHaveURL(/[?&]pricing=freemium/);
  await expect.poll(() => cardNames(page)).toEqual(['Photopea']);
  await expect(page.getByText('Showing 1 of 3')).toBeVisible();

  await page.reload();

  await expect(platforms.getByRole('checkbox', { name: 'web' })).toBeChecked();
  await expect(pricing.getByRole('checkbox', { name: 'Freemium' })).toBeChecked();
  await expect.poll(() => cardNames(page)).toEqual(['Photopea']);

  await pricing.getByRole('checkbox', { name: 'Freemium' }).uncheck();
  await expect(page).not.toHaveURL(/pricing=/);

  await platforms.getByRole('checkbox', { name: 'linux' }).check();

  await expect(page).toHaveURL(/platform=(web%2Clinux|web,linux)/);
  await expect(page.getByText('Showing 3 of 3')).toBeVisible();
});

test('the licence and self-hostable filters narrow by AND', async ({ page }) => {
  await page.goto(photoshop);

  await page.getByRole('combobox', { name: 'Filter by licence' }).selectOption('open');
  await expect.poll(() => cardNames(page)).toEqual(['GIMP', 'Krita']);
  await expect(page).toHaveURL(/[?&]license=open/);

  await page.getByRole('combobox', { name: 'Filter by self-hostability' }).selectOption('yes');
  await expect(page.getByText('No alternatives match these filters.')).toBeVisible();
  await expect(page).toHaveURL(/[?&]self-hosted=yes/);
});

test('a filter combination with no results offers a reset that restores the list', async ({
  page,
}) => {
  await page.goto(photoshop);

  await page
    .getByRole('group', { name: 'Platform' })
    .getByRole('checkbox', { name: 'web' })
    .check();
  await page
    .getByRole('group', { name: 'Pricing model' })
    .getByRole('checkbox', { name: 'Free', exact: true })
    .check();

  await expect(page.getByText('No alternatives match these filters.')).toBeVisible();

  const reset = page.getByRole('button', { name: 'Reset filters' });

  await expect(reset).toBeVisible();
  await reset.click();

  await expect(page.locator('[data-score]')).toHaveCount(3);
  await expect(page.getByText('Showing 3 of 3')).toBeVisible();
  await expect(page).not.toHaveURL(/platform=|pricing=/);
});

for (const width of [360, 1440]) {
  test(`sort and filter controls fit the viewport at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(photoshop);

    await expect(page.getByRole('combobox', { name: 'Sort alternatives by' })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );

    expect(overflow).toBeLessThanOrEqual(0);
  });
}
