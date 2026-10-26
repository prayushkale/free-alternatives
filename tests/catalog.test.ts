import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { catalogSchema } from '../src/lib/schema';

const catalogFile = new URL('../data/alternatives.json', import.meta.url);
const raw: unknown = JSON.parse(readFileSync(catalogFile, 'utf8'));

describe('catalog data', () => {
  it('matches the schema', () => {
    const result = catalogSchema.safeParse(raw);

    if (!result.success) {
      throw new Error(`Invalid catalog data:\n${JSON.stringify(result.error.issues, null, 2)}`);
    }

    expect(result.success).toBe(true);
  });

  const catalog = catalogSchema.parse(raw);

  it('uses a slug derived from the tool name', () => {
    for (const item of catalog.items) {
      const derived = item.name
        .toLowerCase()
        .replace(/&/g, 'and')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

      expect(item.slug, `${item.name} should use the slug "${derived}"`).toBe(derived);
    }
  });

  it('cross-references at least four featured tools for the home page', () => {
    expect(catalog.items.filter((item) => item.featured).length).toBeGreaterThanOrEqual(4);
  });

  it('gives every entry at least one paid product it replaces', () => {
    for (const item of catalog.items) {
      expect(item.replaces.length, item.name).toBeGreaterThan(0);
    }
  });

  it('never lists a tool as replacing itself', () => {
    for (const item of catalog.items) {
      const replacements = item.replaces.map((replacement) => replacement.name.toLowerCase());
      expect(replacements, item.name).not.toContain(item.name.toLowerCase());
    }
  });
});
