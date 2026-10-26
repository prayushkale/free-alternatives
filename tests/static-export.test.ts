import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

type PackageJson = {
  scripts: Record<string, string>;
  dependencies: Record<string, string>;
};

const srcDir = fileURLToPath(new URL('../src/', import.meta.url));

const config = readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8');
const homePage = readFileSync(new URL('../src/app/page.tsx', import.meta.url), 'utf8');
const toolPage = readFileSync(join(srcDir, 'app/t/[slug]/page.tsx'), 'utf8');
const categoryPage = readFileSync(join(srcDir, 'app/c/[category]/page.tsx'), 'utf8');
const searchSource = readFileSync(new URL('../src/lib/search.ts', import.meta.url), 'utf8');
const comboboxSource = readFileSync(
  new URL('../src/components/SearchCombobox.tsx', import.meta.url),
  'utf8',
);
const pkg = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as PackageJson;

describe('static export', () => {
  it('configures Next.js to emit a static site', () => {
    expect(config).toMatch(/output:\s*'export'/);
  });

  it('has no server runtime and builds through Next.js', () => {
    expect(pkg.scripts.build).toBe('next build');
    expect(pkg.dependencies).not.toHaveProperty('astro');
  });

  it('runs typecheck and lint as part of verify', () => {
    expect(pkg.scripts.typecheck).toBe('next typegen && tsc --noEmit');
    expect(pkg.scripts.lint).toBe('eslint .');
    expect(pkg.scripts.verify).toContain('npm run typecheck');
    expect(pkg.scripts.verify).toContain('npm run lint');
  });
});

describe('tool detail pages', () => {
  it('generates a static page for every catalog tool', () => {
    expect(toolPage).toMatch(/export function generateStaticParams/);
    expect(toolPage).toMatch(/toolStaticParams\(\)/);
    expect(toolPage).toMatch(/export const dynamicParams = false/);
  });

  it('ranks alternatives at build time without a client component or network call', () => {
    expect(toolPage).toMatch(/rankedAlternativesFor/);
    expect(toolPage).not.toMatch(/'use client'/);
    expect(toolPage).not.toMatch(/\bfetch\s*\(/);
  });
});

describe('category pages', () => {
  it('generates a static page per populated category with no fallback route', () => {
    expect(categoryPage).toMatch(/export function generateStaticParams/);
    expect(categoryPage).toMatch(/categoryStaticParams\(\)/);
    expect(categoryPage).toMatch(/export const dynamicParams = false/);
  });

  it('renders from the local catalog at build time and 404s unknown categories', () => {
    expect(categoryPage).toMatch(/notFound\(\)/);
    expect(categoryPage).not.toMatch(/'use client'/);
    expect(categoryPage).not.toMatch(/\bfetch\s*\(/);
  });

  it('links the home page and both tool page variants to category pages', () => {
    expect(homePage).toMatch(/categoryListings\(\)/);
    expect(homePage).toMatch(/\/c\/\$\{/);
    expect(toolPage).toMatch(/\/c\/\$\{/);
  });
});

describe('search index', () => {
  it('is built from the local catalog during the static build', () => {
    expect(homePage).toMatch(/buildSearchIndex\(alternativeEntries\)/);
  });

  it('does not call a search service or the network at runtime', () => {
    for (const source of [searchSource, comboboxSource]) {
      expect(source).not.toMatch(/\bfetch\s*\(/);
      expect(source).not.toMatch(/XMLHttpRequest|algolia|typesense|elasticsearch/i);
      expect(source).not.toMatch(/https?:\/\//);
    }
  });
});
