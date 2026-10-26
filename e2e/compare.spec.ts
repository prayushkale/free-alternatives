import { expect, test } from '@playwright/test';

const tableName = 'Selected alternatives compared by attribute';

test('selecting alternatives enables comparison and blocks a fourth choice', async ({ page }) => {
  await page.goto('/t/microsoft-teams');

  const picker = page.getByRole('group', { name: 'Compare alternatives' });
  const boxes = picker.getByRole('checkbox');
  const compareLink = page.getByRole('link', { name: 'Compare selected' });

  await expect(boxes).toHaveCount(6);
  await expect(compareLink).toHaveCount(0);

  await boxes.nth(0).check();
  await expect(picker.getByText('1 of 3 selected')).toBeVisible();
  await expect(compareLink).toHaveCount(0);

  await boxes.nth(1).check();
  await expect(picker.getByText('2 of 3 selected')).toBeVisible();
  await expect(compareLink).toBeVisible();

  await boxes.nth(2).check();
  await expect(picker.getByText('3 of 3 selected')).toBeVisible();

  await boxes.nth(3).click();
  await expect(boxes.nth(3)).not.toBeChecked();
  await expect(picker.getByRole('alert')).toContainText('3 alternatives at most');
  await expect(picker.getByText('3 of 3 selected')).toBeVisible();
  await expect(boxes.nth(0)).toBeChecked();
  await expect(boxes.nth(1)).toBeChecked();
  await expect(boxes.nth(2)).toBeChecked();

  await boxes.nth(0).uncheck();
  await expect(picker.getByRole('alert')).toHaveCount(0);
  await expect(picker.getByText('2 of 3 selected')).toBeVisible();

  await boxes.nth(3).check();
  await expect(boxes.nth(3)).toBeChecked();
  await expect(picker.getByText('3 of 3 selected')).toBeVisible();
});

test('the comparison aligns attributes in rows and marks the best value', async ({ page }) => {
  await page.goto('/t/adobe-photoshop?compare=gimp,photopea');

  const table = page.getByRole('table', { name: tableName });

  await expect(table).toBeVisible();

  const headers = table.getByRole('columnheader');

  await expect(headers).toHaveCount(3);
  await expect(headers.nth(0)).toHaveText('Attribute');
  await expect(headers.nth(1)).toContainText('GIMP');
  await expect(headers.nth(2)).toContainText('Photopea');

  const row = (name: string) =>
    table.locator('tbody tr').filter({ has: page.getByRole('rowheader', { name, exact: true }) });

  await expect(row('Ranking score').getByRole('cell')).toHaveCount(2);
  await expect(row('Ranking score').getByText('Best')).toHaveCount(1);
  await expect(row('Ranking score').getByRole('cell').first()).toContainText('Best');
  await expect(row('Self-hostable').getByText('Best')).toHaveCount(0);

  for (const label of ['GitHub stars', 'Last activity']) {
    await expect(row(label).getByText('Unknown')).toHaveCount(2);
  }
});

test('the compare state is encoded in the URL and restored on reload', async ({ page }) => {
  await page.goto('/t/adobe-photoshop');

  const picker = page.getByRole('group', { name: 'Compare alternatives' });

  await picker.getByRole('checkbox', { name: 'Compare GIMP' }).check();
  await picker.getByRole('checkbox', { name: 'Compare Photopea' }).check();

  await expect(page).toHaveURL(/\?compare=(gimp,photopea|photopea,gimp)$/);

  await page.reload();

  await expect(picker.getByRole('checkbox', { name: 'Compare GIMP' })).toBeChecked();
  await expect(picker.getByRole('checkbox', { name: 'Compare Photopea' })).toBeChecked();
  await expect(page.getByRole('table', { name: tableName })).toBeVisible();

  await picker.getByRole('button', { name: 'Clear' }).click();

  await expect(picker.getByRole('checkbox', { name: 'Compare GIMP' })).not.toBeChecked();
  await expect(page.getByRole('table', { name: tableName })).toHaveCount(0);
  await expect(page).not.toHaveURL(/compare=/);
});

for (const width of [360, 1440]) {
  test(`the comparison view fits the viewport at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/t/adobe-photoshop?compare=gimp,krita,photopea');

    await expect(page.getByRole('table', { name: tableName })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );

    expect(overflow).toBeLessThanOrEqual(0);
  });
}
