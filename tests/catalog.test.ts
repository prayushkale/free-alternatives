import { readFileSync } from 'node:fs';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { catalogSchema, type Alternative, type Catalog, type PaidTool } from '../src/lib/schema';

const catalogFile = new URL('../data/alternatives.json', import.meta.url);
const raw: unknown = JSON.parse(readFileSync(catalogFile, 'utf8'));

type RawCatalog = {
  schemaVersion: number;
  updatedAt: string;
  paidTools: Array<Record<string, unknown>>;
  alternatives: Array<Record<string, unknown>>;
};

function cloneCatalog(): RawCatalog {
  return structuredClone(raw) as RawCatalog;
}

function firstAlternative(catalog: RawCatalog): Record<string, unknown> {
  const alternative = catalog.alternatives[0];

  if (!alternative) {
    throw new Error('Fixture has no alternatives');
  }

  return alternative;
}

function firstPaidTool(catalog: RawCatalog): Record<string, unknown> {
  const paidTool = catalog.paidTools[0];

  if (!paidTool) {
    throw new Error('Fixture has no paid tools');
  }

  return paidTool;
}

function paidToolBySlug(catalog: RawCatalog, slug: unknown): Record<string, unknown> {
  const paidTool = catalog.paidTools.find((tool) => tool.slug === slug);

  if (!paidTool) {
    throw new Error(`Fixture has no paid tool "${String(slug)}"`);
  }

  return paidTool;
}

function replacementSlugs(alternative: Record<string, unknown>): string[] {
  const slugs = alternative.replaces;

  if (!Array.isArray(slugs) || slugs.length === 0) {
    throw new Error('Fixture alternative has no replacements');
  }

  return slugs as string[];
}

function paidToolFor(
  catalog: RawCatalog,
  alternative: Record<string, unknown>,
): Record<string, unknown> {
  const [slug] = replacementSlugs(alternative);

  return paidToolBySlug(catalog, slug);
}

function alternativeWithReplacements(catalog: RawCatalog, count: number): Record<string, unknown> {
  const alternative = catalog.alternatives.find((item) => replacementSlugs(item).length >= count);

  if (!alternative) {
    throw new Error(`Fixture has no alternative with ${count} replacements`);
  }

  return alternative;
}

function capabilitiesOf(paidTool: Record<string, unknown>): string[] {
  const { capabilities } = paidTool;

  return Array.isArray(capabilities) ? (capabilities as string[]) : [];
}

describe('catalog data', () => {
  it('matches the schema', () => {
    const result = catalogSchema.safeParse(raw);

    if (!result.success) {
      throw new Error(`Invalid catalog data:\n${JSON.stringify(result.error.issues, null, 2)}`);
    }

    expect(result.success).toBe(true);
  });

  const catalog = catalogSchema.parse(raw);

  it('uses a slug derived from the alternative name', () => {
    for (const alternative of catalog.alternatives) {
      const derived = alternative.name
        .toLowerCase()
        .replace(/&/g, 'and')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

      expect(alternative.slug, `${alternative.name} should use the slug "${derived}"`).toBe(
        derived,
      );
    }
  });

  it('cross-references at least four featured alternatives for the home page', () => {
    expect(
      catalog.alternatives.filter((alternative) => alternative.featured).length,
    ).toBeGreaterThanOrEqual(4);
  });

  it('requires a source URL and verified date for every alternative', () => {
    for (const alternative of catalog.alternatives) {
      expect(alternative.sourceUrl, alternative.name).toMatch(/^https:\/\//);
      expect(alternative.verifiedAt, alternative.name).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('links every alternative to at least one existing paid tool', () => {
    const paidSlugs = new Set(catalog.paidTools.map((paidTool) => paidTool.slug));

    for (const alternative of catalog.alternatives) {
      expect(alternative.replaces.length, alternative.name).toBeGreaterThan(0);

      for (const slug of alternative.replaces) {
        expect(paidSlugs.has(slug), `${alternative.name} references unknown tool "${slug}"`).toBe(
          true,
        );
      }
    }
  });

  it('gives every paid tool at least one alternative', () => {
    const referenced = new Set(catalog.alternatives.flatMap((alternative) => alternative.replaces));

    for (const paidTool of catalog.paidTools) {
      expect(referenced.has(paidTool.slug), paidTool.name).toBe(true);
    }
  });

  it('covers at least 60 paid tools across at least 8 categories', () => {
    expect(catalog.paidTools.length).toBeGreaterThanOrEqual(60);

    const categories = new Set(catalog.paidTools.map((paidTool) => paidTool.category));

    expect(categories.size).toBeGreaterThanOrEqual(8);
  });

  it('gives every paid tool at least three alternatives', () => {
    const counts = new Map<string, number>();

    for (const alternative of catalog.alternatives) {
      for (const slug of alternative.replaces) {
        counts.set(slug, (counts.get(slug) ?? 0) + 1);
      }
    }

    for (const paidTool of catalog.paidTools) {
      expect(counts.get(paidTool.slug) ?? 0, paidTool.name).toBeGreaterThanOrEqual(3);
    }
  });

  it('curates 2-8 capabilities on every paid tool and covers on every alternative', () => {
    const paidToolsBySlug = new Map(catalog.paidTools.map((tool) => [tool.slug, tool]));

    for (const paidTool of catalog.paidTools) {
      expect(paidTool.capabilities, paidTool.name).toBeDefined();
      expect(paidTool.capabilities?.length ?? 0, paidTool.name).toBeGreaterThanOrEqual(2);
      expect(paidTool.capabilities?.length ?? 0, paidTool.name).toBeLessThanOrEqual(8);
    }

    for (const alternative of catalog.alternatives) {
      const covers = alternative.covers ?? [];

      expect(covers.length, alternative.name).toBeGreaterThan(0);

      const declared = new Set(
        alternative.replaces.flatMap((slug) => paidToolsBySlug.get(slug)?.capabilities ?? []),
      );

      for (const capability of covers) {
        expect(
          declared.has(capability),
          `${alternative.name} covers "${capability}" but no replaced paid tool declares it`,
        ).toBe(true);
      }
    }
  });

  it('never lists a tool as replacing itself', () => {
    const paidNames = new Map(
      catalog.paidTools.map((paidTool) => [paidTool.slug, paidTool.name.toLowerCase()]),
    );

    for (const alternative of catalog.alternatives) {
      for (const slug of alternative.replaces) {
        expect(paidNames.get(slug), alternative.name).not.toBe(alternative.name.toLowerCase());
      }
    }
  });
});

describe('catalog types', () => {
  it('exposes every required field through the inferred types', () => {
    expectTypeOf<Alternative['sourceUrl']>().toEqualTypeOf<string>();
    expectTypeOf<Alternative['verifiedAt']>().toEqualTypeOf<string>();
    expectTypeOf<Alternative['covers']>().toEqualTypeOf<string[] | undefined>();
    expectTypeOf<PaidTool['capabilities']>().toEqualTypeOf<string[] | undefined>();
    expectTypeOf<PaidTool['pricing']>().toEqualTypeOf<{ amount: string; currency: 'USD' }>();
    expectTypeOf<Catalog['paidTools']>().toEqualTypeOf<PaidTool[]>();
    expectTypeOf<Catalog['alternatives']>().toEqualTypeOf<Alternative[]>();
  });
});

describe('catalog schema', () => {
  it('rejects an alternative missing its source URL', () => {
    const data = cloneCatalog();
    Reflect.deleteProperty(firstAlternative(data), 'sourceUrl');

    const result = catalogSchema.safeParse(data);

    expect(result.success).toBe(false);

    if (!result.success) {
      const paths = result.error.issues.map((issue) => issue.path.join('.'));
      expect(paths).toContain('alternatives.0.sourceUrl');
    }
  });

  it('rejects an alternative missing its verified date', () => {
    const data = cloneCatalog();
    Reflect.deleteProperty(firstAlternative(data), 'verifiedAt');

    const result = catalogSchema.safeParse(data);

    expect(result.success).toBe(false);

    if (!result.success) {
      const paths = result.error.issues.map((issue) => issue.path.join('.'));
      expect(paths).toContain('alternatives.0.verifiedAt');
    }
  });

  it('rejects a paid tool missing its pricing', () => {
    const data = cloneCatalog();
    Reflect.deleteProperty(firstPaidTool(data), 'pricing');

    const result = catalogSchema.safeParse(data);

    expect(result.success).toBe(false);

    if (!result.success) {
      const paths = result.error.issues.map((issue) => issue.path.join('.'));
      expect(paths).toContain('paidTools.0.pricing');
    }
  });

  it('rejects a reference to a paid tool that does not exist', () => {
    const data = cloneCatalog();
    firstAlternative(data).replaces = ['not-a-real-paid-tool'];

    expect(catalogSchema.safeParse(data).success).toBe(false);
  });

  it('rejects a duplicate slug', () => {
    const data = cloneCatalog();
    const first = firstPaidTool(data);
    const second = data.paidTools[1];

    if (!second) {
      throw new Error('Fixture needs at least two paid tools');
    }

    second.slug = first.slug;

    expect(catalogSchema.safeParse(data).success).toBe(false);
  });

  it('rejects an unknown field so a typo cannot pass silently', () => {
    const data = cloneCatalog();
    firstAlternative(data).sourceURL = 'https://example.com';

    expect(catalogSchema.safeParse(data).success).toBe(false);
  });

  it('requires schemaVersion 3', () => {
    const data = cloneCatalog();
    data.schemaVersion = 2;

    expect(catalogSchema.safeParse(data).success).toBe(false);
  });

  it('accepts a catalog whose paid tools and alternatives have no capability tags', () => {
    expect(catalogSchema.safeParse(cloneCatalog()).success).toBe(true);
  });

  it('accepts covers that a replaced paid tool declares', () => {
    const data = cloneCatalog();
    const alternative = firstAlternative(data);
    const paidTool = paidToolFor(data, alternative);
    paidTool.capabilities = [...new Set([...capabilitiesOf(paidTool), 'layer-editing'])];
    alternative.covers = ['layer-editing'];

    expect(catalogSchema.safeParse(data).success).toBe(true);
  });

  it('accepts a capability declared by any one of the replaced paid tools', () => {
    const data = cloneCatalog();
    const alternative = alternativeWithReplacements(data, 2);
    const [, secondSlug] = replacementSlugs(alternative);
    const paidTool = paidToolBySlug(data, secondSlug);
    paidTool.capabilities = [...new Set([...capabilitiesOf(paidTool), 'layout-grid'])];
    alternative.covers = ['layout-grid'];

    expect(catalogSchema.safeParse(data).success).toBe(true);
  });

  it('rejects covers with a capability none of the replaced paid tools declares', () => {
    const data = cloneCatalog();
    const alternative = firstAlternative(data);
    paidToolFor(data, alternative).capabilities = ['layer-editing', 'non-destructive-editing'];
    alternative.covers = ['layer-editing', 'vector-editing'];

    const result = catalogSchema.safeParse(data);

    expect(result.success).toBe(false);

    if (!result.success) {
      const paths = result.error.issues.map((issue) => issue.path.join('.'));
      expect(paths).toContain('alternatives.0.covers.1');
      expect(result.error.issues.some((issue) => issue.message.includes('vector-editing'))).toBe(
        true,
      );
    }
  });

  const invalidCapabilityLists: Array<[string, string[], string]> = [
    ['an empty list', [], 'paidTools.0.capabilities'],
    ['a duplicate', ['layer-editing', 'layer-editing'], 'paidTools.0.capabilities.1'],
    ['a non-kebab-case value', ['Layer Editing', 'vector'], 'paidTools.0.capabilities.0'],
    [
      'more than eight values',
      ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'],
      'paidTools.0.capabilities',
    ],
  ];

  it.each(invalidCapabilityLists)('rejects capabilities with %s', (_label, capabilities, path) => {
    const data = cloneCatalog();
    firstPaidTool(data).capabilities = capabilities;

    const result = catalogSchema.safeParse(data);

    expect(result.success).toBe(false);

    if (!result.success) {
      const paths = result.error.issues.map((issue) => issue.path.join('.'));
      expect(paths).toContain(path);
    }
  });
});
