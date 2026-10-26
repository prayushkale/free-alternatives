import { expect, test } from '@playwright/test';
import { openRoute, type Theme } from './support/theme';

const routes = [
  { name: 'home', path: '/' },
  { name: 'paid-tool', path: '/t/adobe-photoshop' },
  { name: 'category', path: '/c/design' },
];

const themes: Theme[] = ['light', 'dark'];

for (const route of routes) {
  for (const theme of themes) {
    // The first viewport is the page a visitor meets, and a full-page capture of the 120-row home
    // page is multiple megabytes per baseline. theme-contrast.spec.ts checks every text element in
    // the whole document instead, so the screenshot only has to pin the rendered layout.
    test(`visual baseline: ${route.name} in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await openRoute(page, route.path, theme);

      await expect(page).toHaveScreenshot(`${route.name}-${theme}.png`);
    });
  }
}
