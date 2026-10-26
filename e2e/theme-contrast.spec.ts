import { expect, test, type Page } from '@playwright/test';
import {
  collectTextSamples,
  measureContrast,
  parseCssColour,
  relativeLuminance,
  textContrastFailures,
} from './support/contrast';
import { openRoute, type Theme } from './support/theme';

type Route = { name: string; path: string };

const routes: Route[] = [
  { name: 'the home page', path: '/' },
  { name: 'a paid tool page', path: '/t/adobe-photoshop' },
  { name: 'a category page', path: '/c/design' },
];

const themes: Theme[] = ['light', 'dark'];

for (const route of routes) {
  test(`${route.name} swaps its computed colours and keeps AA text contrast in both themes`, async ({
    page,
  }) => {
    const palettes: Partial<Record<Theme, Awaited<ReturnType<typeof readPalette>>>> = {};

    for (const theme of themes) {
      await openRoute(page, route.path, theme);

      const palette = await readPalette(page);
      palettes[theme] = palette;

      expect.soft(palette.theme, `${route.path} while the OS asks for another theme`).toBe(theme);

      const bodyContrast = measureContrast(palette.bodyText, palette.surface);

      expect
        .soft(bodyContrast, `${route.path} body text in ${theme}: ${bodyContrast.toFixed(2)}:1`)
        .toBeGreaterThanOrEqual(4.5);

      const samples = await collectTextSamples(page);

      expect(samples.length, `${route.path} should render real text`).toBeGreaterThan(10);
      expect(
        textContrastFailures(samples),
        `${route.path} has text below AA contrast in ${theme}`,
      ).toEqual([]);
    }

    const light = palettes.light;
    const dark = palettes.dark;

    if (!light || !dark) {
      throw new Error(`${route.path} did not render in both themes`);
    }

    expect(dark.surface).not.toBe(light.surface);
    expect(dark.bodyText).not.toBe(light.bodyText);
    expect(dark.mutedText).not.toBe(light.mutedText);
    expect(dark.border).not.toBe(light.border);

    expect(relativeLuminance(parseCssColour(dark.surface))).toBeLessThan(
      relativeLuminance(parseCssColour(light.surface)),
    );
    expect(relativeLuminance(parseCssColour(dark.bodyText))).toBeGreaterThan(
      relativeLuminance(parseCssColour(light.bodyText)),
    );
  });
}

test('follows prefers-color-scheme when no preference is stored', async ({ page }) => {
  for (const theme of themes) {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto('/t/adobe-photoshop');

    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

    const palette = await readPalette(page);
    const ratio = measureContrast(palette.bodyText, palette.surface);

    expect(ratio, `body text in ${theme}`).toBeGreaterThanOrEqual(4.5);
    expect(await page.evaluate(() => localStorage.getItem('free-alternatives.theme'))).toBeNull();
  }
});

async function readPalette(page: Page) {
  return page.evaluate(() => {
    const html = getComputedStyle(document.documentElement);
    const body = getComputedStyle(document.body);
    const header = document.querySelector('header');
    const kicker = document.querySelector('.kicker');

    return {
      theme: document.documentElement.dataset.theme ?? null,
      surface: html.backgroundColor,
      bodyBackground: body.backgroundColor,
      bodyText: body.color,
      mutedText: kicker ? getComputedStyle(kicker).color : body.color,
      border: header ? getComputedStyle(header).borderBottomColor : '',
    };
  });
}
