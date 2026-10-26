export const THEME_STORAGE_KEY = 'free-alternatives.theme';

const THEME_CHANGE_EVENT = 'free-alternatives:themechange';

export type ThemePreference = 'system' | 'light' | 'dark';

export type ResolvedTheme = 'light' | 'dark';

let memoryPreference: ThemePreference | null = null;

export function parseThemePreference(value: string | null | undefined): ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'system';
}

export function resolveTheme(preference: ThemePreference, prefersDark: boolean): ResolvedTheme {
  if (preference === 'system') {
    return prefersDark ? 'dark' : 'light';
  }

  return preference;
}

export function nextThemePreference(preference: ThemePreference): ThemePreference {
  if (preference === 'system') {
    return 'light';
  }

  if (preference === 'light') {
    return 'dark';
  }

  return 'system';
}

export function getServerThemePreference(): ThemePreference {
  return 'system';
}

export function readThemePreference(): ThemePreference {
  try {
    return parseThemePreference(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return memoryPreference ?? 'system';
  }
}

export function storeThemePreference(preference: ThemePreference): void {
  memoryPreference = preference;

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Storage can be blocked; the in-memory choice still applies for this page.
  }

  window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}

export function subscribeToThemePreference(onChange: () => void): () => void {
  window.addEventListener('storage', onChange);
  window.addEventListener(THEME_CHANGE_EVENT, onChange);

  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(THEME_CHANGE_EVENT, onChange);
  };
}

export const themeInitialisationScript = `(function () {
  var preference = 'system';
  try {
    preference = localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)}) || 'system';
  } catch (error) {
    preference = 'system';
  }
  var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  var theme = preference === 'light' || preference === 'dark' ? preference : prefersDark ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', theme);
})();`;
