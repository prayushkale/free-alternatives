import { describe, expect, it } from 'vitest';
import {
  nextThemePreference,
  parseThemePreference,
  resolveTheme,
  THEME_STORAGE_KEY,
  themeInitialisationScript,
} from '../src/lib/theme';

type FirstPaintInput = {
  stored: string | null;
  prefersDark: boolean;
  storageUnavailable?: boolean;
};

function themeAtFirstPaint({
  stored,
  prefersDark,
  storageUnavailable = false,
}: FirstPaintInput): string | undefined {
  const attributes = new Map<string, string>();
  const documentElement = {
    setAttribute(name: string, value: string) {
      attributes.set(name, value);
    },
  };
  const localStorage = {
    getItem(key: string) {
      expect(key).toBe(THEME_STORAGE_KEY);

      if (storageUnavailable) {
        throw new Error('storage disabled');
      }

      return stored;
    },
  };
  const window = {
    matchMedia(query: string) {
      expect(query).toBe('(prefers-color-scheme: dark)');

      return { matches: prefersDark };
    },
  };

  new Function('window', 'document', 'localStorage', themeInitialisationScript)(
    window,
    { documentElement },
    localStorage,
  );

  return attributes.get('data-theme');
}

describe('theme preference', () => {
  it('accepts the three documented preferences and falls back to system', () => {
    expect(parseThemePreference('system')).toBe('system');
    expect(parseThemePreference('light')).toBe('light');
    expect(parseThemePreference('dark')).toBe('dark');
    expect(parseThemePreference(null)).toBe('system');
    expect(parseThemePreference('')).toBe('system');
    expect(parseThemePreference('sepia')).toBe('system');
  });

  it('resolves the system preference from the OS setting', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });

  it('keeps an explicit preference when the OS setting disagrees', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });

  it('cycles system to light to dark and back', () => {
    expect(nextThemePreference('system')).toBe('light');
    expect(nextThemePreference('light')).toBe('dark');
    expect(nextThemePreference('dark')).toBe('system');
  });
});

describe('theme initialisation script', () => {
  it('uses the OS theme on a fresh visit', () => {
    expect(themeAtFirstPaint({ stored: null, prefersDark: true })).toBe('dark');
    expect(themeAtFirstPaint({ stored: null, prefersDark: false })).toBe('light');
  });

  it('paints a stored preference before first paint', () => {
    expect(themeAtFirstPaint({ stored: 'dark', prefersDark: false })).toBe('dark');
    expect(themeAtFirstPaint({ stored: 'light', prefersDark: true })).toBe('light');
  });

  it('follows the OS when the stored preference is system', () => {
    expect(themeAtFirstPaint({ stored: 'system', prefersDark: true })).toBe('dark');
    expect(themeAtFirstPaint({ stored: 'system', prefersDark: false })).toBe('light');
  });

  it('ignores an unknown stored value and follows the OS', () => {
    expect(themeAtFirstPaint({ stored: 'sepia', prefersDark: true })).toBe('dark');
  });

  it('falls back to the OS when storage is unavailable', () => {
    expect(themeAtFirstPaint({ stored: null, prefersDark: true, storageUnavailable: true })).toBe(
      'dark',
    );
  });
});
