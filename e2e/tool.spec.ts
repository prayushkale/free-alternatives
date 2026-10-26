import { expect, test } from '@playwright/test';

const paidPath = '/t/adobe-photoshop';

test('a paid tool page lists its alternatives with the choice detail', async ({ page }) => {
  await page.goto(paidPath);

  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Adobe Photoshop alternatives',
  );
  await expect(page.getByText('$22.99/mo')).toBeVisible();

  const cards = page.locator('[data-score]');

  await expect(cards).toHaveCount(3);

  const scores = await cards.evaluateAll((elements) =>
    elements.map((element) => Number(element.getAttribute('data-score'))),
  );

  expect(scores).toEqual([...scores].sort((left, right) => right - left));

  const gimp = cards.filter({ has: page.getByRole('heading', { name: 'GIMP', exact: true }) });

  await expect(gimp).toHaveCount(1);
  await expect(gimp).toContainText('GPL-3.0');
  await expect(gimp).toContainText('macos');
  await expect(gimp).toContainText('Self-hostable');
  await expect(gimp).toContainText('Repo activity');
  await expect(gimp).toContainText('Last verified');
  await expect(gimp.getByRole('link', { name: 'Site', exact: true })).toHaveAttribute(
    'href',
    'https://www.gimp.org',
  );
  await expect(gimp.getByRole('link', { name: 'Repo', exact: true })).toHaveAttribute(
    'href',
    'https://gitlab.gnome.org/GNOME/gimp',
  );
  await expect(gimp.getByRole('link', { name: 'Report an issue' })).toHaveAttribute(
    'href',
    'https://gitlab.gnome.org/GNOME/gimp/-/issues/new',
  );
});

test('an alternative page links back to the paid tool it replaces', async ({ page }) => {
  await page.goto('/t/gimp');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('GIMP');
  await expect(
    page.getByRole('link', { name: 'See all Adobe Photoshop alternatives' }),
  ).toHaveAttribute('href', '/t/adobe-photoshop');
});

for (const width of [360, 1440]) {
  test(`the tool page renders without horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(paidPath);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );

    expect(overflow).toBeLessThanOrEqual(0);
    await expect(page.getByRole('heading', { name: 'Free alternatives' })).toBeVisible();
    await expect(page.locator('[data-score]').first()).toBeVisible();
  });
}

test('an unknown slug renders the 404 state', async ({ page }) => {
  const response = await page.goto('/t/not-a-real-tool');

  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nothing at this address.');
});
