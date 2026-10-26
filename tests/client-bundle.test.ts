import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function read(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
}

function hasValueImport(source: string, specifier: string): boolean {
  const escaped = specifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  return new RegExp(`import\\s+(?!type\\s)(?:(?!;)[\\s\\S])*?from\\s+'${escaped}'`).test(source);
}

const CLIENT_FILES = ['src/lib/browse.ts', 'src/components/AlternativeBrowser.tsx'];

const SERVER_MODULES = ['./schema', '@/lib/schema', './ranking', '@/lib/ranking', 'zod'];

describe('client bundle boundary', () => {
  it('keeps the filter constants dependency-free', () => {
    for (const path of ['src/lib/filter-values.ts', 'src/lib/license-groups.ts']) {
      expect(read(path), `${path} must not import anything`).not.toMatch(/^import\s/m);
    }
  });

  it('does not value-import server modules from the sort and filter client code', () => {
    for (const path of CLIENT_FILES) {
      const source = read(path);

      for (const specifier of SERVER_MODULES) {
        expect(hasValueImport(source, specifier), `${path} imports ${specifier}`).toBe(false);
      }
    }
  });
});
