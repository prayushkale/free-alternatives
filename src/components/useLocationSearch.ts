'use client';

import { useSyncExternalStore } from 'react';

const locationListeners = new Set<() => void>();

function subscribeToLocation(onChange: () => void): () => void {
  locationListeners.add(onChange);
  window.addEventListener('popstate', onChange);

  return () => {
    locationListeners.delete(onChange);
    window.removeEventListener('popstate', onChange);
  };
}

function readLocationSearch(): string {
  return window.location.search;
}

function readServerLocationSearch(): string {
  return '';
}

export function useLocationSearch(): string {
  return useSyncExternalStore(subscribeToLocation, readLocationSearch, readServerLocationSearch);
}

export function replaceLocation(url: string): void {
  window.history.replaceState(null, '', url);

  for (const listener of locationListeners) {
    listener();
  }
}
