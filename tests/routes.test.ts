import { describe, expect, it } from 'vitest';
import { catalog } from '../src/lib/catalog';
import { findAlternative, toolStaticParams } from '../src/lib/routes';

describe('tool routes', () => {
  it('generates exactly one static route per catalog entry', () => {
    const params = toolStaticParams();
    const slugs = params.map((param) => param.slug).sort();

    expect(params).toHaveLength(catalog.items.length);
    expect(slugs).toEqual(catalog.items.map((item) => item.slug).sort());
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('finds a catalog entry by slug and rejects unknown slugs', () => {
    const first = catalog.items[0];

    expect(first).toBeDefined();
    if (!first) return;

    expect(findAlternative(first.slug)?.name).toBe(first.name);
    expect(findAlternative('not-a-real-tool')).toBeUndefined();
  });
});
