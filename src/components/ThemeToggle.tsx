'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  getServerThemePreference,
  nextThemePreference,
  readThemePreference,
  resolveTheme,
  storeThemePreference,
  subscribeToThemePreference,
  type ThemePreference,
} from '@/lib/theme';
import styles from './ThemeToggle.module.css';

const labels: Record<ThemePreference, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

const states: Record<ThemePreference, string> = {
  system: 'follow system',
  light: 'light',
  dark: 'dark',
};

function applyTheme(preference: ThemePreference) {
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

  document.documentElement.setAttribute('data-theme', resolveTheme(preference, prefersDark));
}

function ThemeIcon({ preference }: { preference: ThemePreference }) {
  if (preference === 'light') {
    return (
      <svg className={styles.icon} viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="3.5" />
        <path d="M10 1.5v2M10 16.5v2M1.5 10h2M16.5 10h2M3.9 3.9l1.4 1.4M14.7 14.7l1.4 1.4M16.1 3.9l-1.4 1.4M5.3 14.7l-1.4 1.4" />
      </svg>
    );
  }

  if (preference === 'dark') {
    return (
      <svg className={styles.icon} viewBox="0 0 20 20" aria-hidden="true">
        <path d="M16.5 12.2A7 7 0 0 1 7.8 3.5a7 7 0 1 0 8.7 8.7Z" />
      </svg>
    );
  }

  return (
    <svg className={styles.icon} viewBox="0 0 20 20" aria-hidden="true">
      <rect x="2.5" y="3.5" width="15" height="10.5" rx="1" />
      <path d="M7 17h6M10 14v3" />
    </svg>
  );
}

export default function ThemeToggle() {
  const preference = useSyncExternalStore(
    subscribeToThemePreference,
    readThemePreference,
    getServerThemePreference,
  );
  const hydrated = useRef(false);
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');

    function applySystemTheme() {
      if (readThemePreference() === 'system') {
        document.documentElement.setAttribute('data-theme', query.matches ? 'dark' : 'light');
      }
    }

    query.addEventListener('change', applySystemTheme);

    return () => query.removeEventListener('change', applySystemTheme);
  }, []);

  useEffect(() => {
    if (!hydrated.current) {
      hydrated.current = true;
      return;
    }

    applyTheme(preference);
  }, [preference]);

  function toggleTheme() {
    const next = nextThemePreference(preference);

    storeThemePreference(next);
    applyTheme(next);
    setAnnouncement(`Theme set to ${states[next]}.`);
  }

  const next = nextThemePreference(preference);

  return (
    <>
      <button
        type="button"
        className={styles.toggle}
        aria-label={`Theme: ${states[preference]}. Switch to ${next}.`}
        onClick={toggleTheme}
      >
        <ThemeIcon preference={preference} />
        <span className={styles.label}>{labels[preference]}</span>
      </button>
      <span className="visually-hidden" role="status">
        {announcement}
      </span>
    </>
  );
}
