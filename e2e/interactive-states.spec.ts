import { expect, test, type Locator, type Page } from '@playwright/test';
import { collectTextSamples, measureContrast, textContrastFailures } from './support/contrast';
import { cssToken, openRoute, type Theme } from './support/theme';

const themes: Theme[] = ['light', 'dark'];

function themeToggle(page: Page) {
  return page.getByRole('button', { name: /^Theme:/ });
}

async function expectAA(page: Page, root: string, context: string): Promise<void> {
  const samples = await collectTextSamples(page, root);

  expect(samples.length, `${context} should render text`).toBeGreaterThan(0);
  expect(textContrastFailures(samples), `${context} falls below AA contrast`).toEqual([]);
}

async function tabUntilFocused(page: Page, target: Locator, limit = 80): Promise<void> {
  for (let presses = 0; presses < limit; presses += 1) {
    await page.keyboard.press('Tab');

    if (await target.evaluate((element) => element === document.activeElement)) {
      return;
    }
  }

  throw new Error(`The target never received keyboard focus within ${limit} presses`);
}

test('hover states keep AA contrast in both themes', async ({ page }) => {
  for (const theme of themes) {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openRoute(page, '/', theme);

    const row = page.locator('#catalog li').first();
    const surfaceSubtle = await cssToken(page, '--surface-subtle');
    const restingBackground = await row.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    );

    await row.hover();
    await expect
      .poll(() => row.evaluate((element) => getComputedStyle(element).backgroundColor))
      .toBe(surfaceSubtle);
    expect(surfaceSubtle, `${theme}: the hover surface must differ from rest`).not.toBe(
      restingBackground,
    );
    await expectAA(page, '#catalog', `${theme}: a hovered catalog row`);

    const navLink = page.getByRole('navigation', { name: 'Primary' }).getByRole('link', {
      name: 'Catalog',
    });
    await navLink.hover();
    await expect
      .poll(() => navLink.evaluate((element) => getComputedStyle(element).color))
      .toBe(await cssToken(page, '--accent'));
    const linkContrast = measureContrast(
      await navLink.evaluate((element) => getComputedStyle(element).color),
      await cssToken(page, '--surface'),
    );

    expect(
      linkContrast,
      `${theme}: a hovered link is ${linkContrast.toFixed(2)}:1`,
    ).toBeGreaterThanOrEqual(4.5);

    const toggle = themeToggle(page);
    await toggle.hover();
    await expect
      .poll(() => toggle.evaluate((element) => getComputedStyle(element).backgroundColor))
      .toBe(surfaceSubtle);
    await expect(toggle).toHaveCSS('color', await cssToken(page, '--text'));
    await expectAA(page, 'header', `${theme}: a hovered theme toggle`);
  }
});

test('focus-visible states draw a ring with AA contrast in both themes', async ({ page }) => {
  for (const theme of themes) {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openRoute(page, '/', theme);

    const focusRing = await cssToken(page, '--focus-ring');
    const surface = await cssToken(page, '--surface');

    await page.keyboard.press('Tab');

    const skipLink = page.getByRole('link', { name: 'Skip to content' });
    await expect(skipLink).toBeFocused();

    await expect(skipLink).toBeInViewport();

    const skipColours = await skipLink.evaluate((element) => {
      const style = getComputedStyle(element);

      return {
        colour: style.color,
        background: style.backgroundColor,
        outline: style.outlineColor,
      };
    });

    expect(skipColours.background).toBe(await cssToken(page, '--text'));
    expect(skipColours.colour).toBe(surface);
    expect(skipColours.outline).toBe(focusRing);
    expect(
      measureContrast(skipColours.colour, skipColours.background),
      `${theme}: the focused skip link`,
    ).toBeGreaterThanOrEqual(4.5);

    const toggle = themeToggle(page);
    await tabUntilFocused(page, toggle);
    await expect
      .poll(() => toggle.evaluate((element) => getComputedStyle(element).outlineColor))
      .toBe(focusRing);
    expect(
      await toggle.evaluate((element) => {
        const style = getComputedStyle(element);

        return { style: style.outlineStyle, width: style.outlineWidth };
      }),
    ).toEqual({ style: 'solid', width: '2px' });
    expect(
      measureContrast(focusRing, surface),
      `${theme}: the toggle focus ring`,
    ).toBeGreaterThanOrEqual(3);

    const search = page.getByRole('combobox', { name: 'Search tools' });
    await tabUntilFocused(page, search);
    await expect
      .poll(() => search.evaluate((element) => getComputedStyle(element).outlineColor))
      .toBe(focusRing);

    const catalogLink = page.locator('#catalog li a').first();
    await tabUntilFocused(page, catalogLink);
    await expect
      .poll(() => catalogLink.evaluate((element) => getComputedStyle(element).outlineColor))
      .toBe(focusRing);
    await expect
      .poll(() =>
        page
          .locator('#catalog li')
          .first()
          .evaluate((element) => getComputedStyle(element).backgroundColor),
      )
      .toBe(await cssToken(page, '--surface-subtle'));
    await expectAA(page, '#catalog', `${theme}: a keyboard-focused catalog row`);
  }
});

test('form fields, the empty state, and the selected suggestion keep AA contrast in both themes', async ({
  page,
}) => {
  for (const theme of themes) {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openRoute(page, '/', theme);

    const search = page.getByRole('combobox', { name: 'Search tools' });
    const surfaceRaised = await cssToken(page, '--surface-raised');

    expect(await search.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(
      surfaceRaised,
    );
    expect(await search.evaluate((element) => getComputedStyle(element).borderTopColor)).toBe(
      await cssToken(page, '--text'),
    );

    const field = await search.evaluate((element) => ({
      colour: getComputedStyle(element).color,
      placeholder: getComputedStyle(element, '::placeholder').color,
      border: getComputedStyle(element).borderTopColor,
    }));

    expect(field.colour).toBe(await cssToken(page, '--text'));
    expect(field.placeholder).toBe(await cssToken(page, '--text-muted'));
    expect(
      measureContrast(field.placeholder, surfaceRaised),
      `${theme}: the search placeholder`,
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      measureContrast(field.border, surfaceRaised),
      `${theme}: the search field border`,
    ).toBeGreaterThanOrEqual(3);

    const emptyState = page.getByRole('heading', { name: 'Popular searches' });

    await expect(emptyState).toBeVisible();
    expect(await emptyState.evaluate((element) => getComputedStyle(element).color)).toBe(
      await cssToken(page, '--text-muted'),
    );
    await expectAA(page, 'main', `${theme}: the empty search state`);

    await search.fill('photoshop');
    await search.press('ArrowDown');

    const selected = page.locator('[role="option"][aria-selected="true"]').first();

    await expect(selected).toBeVisible();
    // Transitions start from the resting colour, so wait for the state colour to settle.
    await expect(selected).toHaveCSS('background-color', await cssToken(page, '--accent-wash'));
    await expectAA(
      page,
      '[role="option"][aria-selected="true"]',
      `${theme}: the selected suggestion`,
    );
    await expect(page).toHaveScreenshot(`search-selected-${theme}.png`, {
      animations: 'disabled',
      caret: 'hide',
    });

    await search.fill('gimpzzz');

    const noResults = page.getByRole('region', { name: 'No results' });

    await expect(noResults).toBeVisible();
    await expectAA(
      page,
      '[role="region"][aria-label="No results"]',
      `${theme}: the no-results panel`,
    );

    const clear = page.getByRole('button', { name: 'Clear search' });

    expect(
      measureContrast(
        await clear.evaluate((element) => getComputedStyle(element).color),
        surfaceRaised,
      ),
      `${theme}: the clear-search action`,
    ).toBeGreaterThanOrEqual(4.5);
    await expect(page).toHaveScreenshot(`search-no-results-${theme}.png`, {
      animations: 'disabled',
      caret: 'hide',
    });
  }
});

test('no disabled control ships yet, so no disabled state can regress unmeasured', async ({
  page,
}) => {
  for (const path of ['/', '/t/adobe-photoshop', '/c/design']) {
    await page.goto(path);

    expect(await page.locator(':disabled').count(), `${path} has a disabled control`).toBe(0);
  }
});
