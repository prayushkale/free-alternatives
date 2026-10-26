import { expect, type Page } from '@playwright/test';
import { THEME_STORAGE_KEY } from '../../src/lib/theme';

export type Theme = 'light' | 'dark';

export async function storeThemePreference(page: Page, theme: Theme): Promise<void> {
  await page.addInitScript(
    ({ key, value }) => {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // The toggle still applies the theme for this page when storage is blocked.
      }
    },
    { key: THEME_STORAGE_KEY, value: theme },
  );
}

/**
 * Loads a route with a stored preference while the OS asks for the opposite theme, so a passing
 * test proves the stored choice wins and that both preference sources reach the same resolution.
 * Reduced motion collapses state transitions, so a colour read straight after a hover or focus sees
 * the final value; both media features must be set together because a later call resets the others.
 */
export async function openRoute(page: Page, path: string, theme: Theme): Promise<void> {
  await page.emulateMedia({
    colorScheme: theme === 'dark' ? 'light' : 'dark',
    reducedMotion: 'reduce',
  });
  await storeThemePreference(page, theme);

  const response = await page.goto(path);

  expect(response?.status(), `${path} should respond 200`).toBe(200);
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

export async function cssToken(page: Page, property: string): Promise<string> {
  return page.evaluate((name) => {
    const probe = document.createElement('span');

    probe.style.backgroundColor = `var(${name})`;
    document.body.append(probe);
    const colour = getComputedStyle(probe).backgroundColor;

    probe.remove();

    return colour;
  }, property);
}
