import { expect, test, type Page } from '@playwright/test';
import { THEME_STORAGE_KEY } from '../src/lib/theme';

function themeToggle(page: Page) {
  return page.getByRole('button', { name: /^Theme:/ });
}

test.describe('with a dark OS preference', () => {
  test.use({ colorScheme: 'dark' });

  test('renders dark on a fresh visit and follows OS changes without a reload', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(themeToggle(page)).toHaveAccessibleName(/Theme: follow system/);
    expect(await page.evaluate((key) => localStorage.getItem(key), THEME_STORAGE_KEY)).toBeNull();

    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });
});

test('choosing light or dark applies immediately and persists across reloads', async ({ page }) => {
  await page.goto('/');

  const html = page.locator('html');
  const toggle = themeToggle(page);

  await expect(html).toHaveAttribute('data-theme', 'light');

  await toggle.click();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(toggle).toHaveAccessibleName(/Theme: light/);
  expect(await page.evaluate((key) => localStorage.getItem(key), THEME_STORAGE_KEY)).toBe('light');

  await toggle.click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(toggle).toHaveAccessibleName(/Theme: dark/);
  expect(await page.evaluate((key) => localStorage.getItem(key), THEME_STORAGE_KEY)).toBe('dark');

  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(toggle).toHaveAccessibleName(/Theme: dark/);

  await toggle.click();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(toggle).toHaveAccessibleName(/Theme: follow system/);
});

test('paints a stored dark preference before the app JavaScript runs', async ({ page }) => {
  await page.goto('/');
  await page.evaluate((key) => localStorage.setItem(key, 'dark'), THEME_STORAGE_KEY);

  await page.route('**/_next/static/**/*.js', (route) => route.abort());
  await page.reload();

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(
    'rgb(16, 19, 23)',
  );
});

test('is keyboard operable with a visible focus ring in both themes', async ({ page }) => {
  await page.goto('/');

  const toggle = themeToggle(page);

  for (let presses = 0; presses < 10; presses += 1) {
    await page.keyboard.press('Tab');

    if (await toggle.evaluate((element) => element === document.activeElement)) {
      break;
    }
  }

  await expect(toggle).toBeFocused();

  const outline = () =>
    toggle.evaluate((element) => {
      const style = getComputedStyle(element);

      return { style: style.outlineStyle, width: style.outlineWidth, color: style.outlineColor };
    });

  expect(await outline()).toEqual({ style: 'solid', width: '2px', color: 'rgb(31, 69, 199)' });

  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await page.keyboard.press('Space');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(toggle).toBeFocused();
  expect(await outline()).toEqual({ style: 'solid', width: '2px', color: 'rgb(169, 194, 255)' });
});

test('keeps the toggle usable without overflowing the phone header', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');

  const toggle = themeToggle(page);
  await expect(toggle).toBeVisible();

  const box = await toggle.boundingBox();

  expect(box).not.toBeNull();
  expect(box?.width).toBeGreaterThanOrEqual(44);
  expect(box?.height).toBeGreaterThanOrEqual(44);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );

  expect(overflow).toBeLessThanOrEqual(0);
});

test('renders the toggle on every route and honours the stored preference', async ({ page }) => {
  await page.goto('/');
  await page.evaluate((key) => localStorage.setItem(key, 'dark'), THEME_STORAGE_KEY);

  for (const path of ['/t/gimp', '/t/not-a-real-tool']) {
    await page.goto(path);

    await expect(themeToggle(page)).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  }
});
