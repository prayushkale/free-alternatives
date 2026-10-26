import { describe, expect, it } from 'vitest';
import { alternativeEntries } from '../src/lib/catalog';
import { findAlternative, toolStaticParams } from '../src/lib/routes';

describe('tool routes', () => {
  it('generates exactly one static route per alternative', () => {
    const params = toolStaticParams();
    const slugs = params.map((param) => param.slug).sort();

    expect(params).toHaveLength(alternativeEntries.length);
    expect(slugs).toEqual(alternativeEntries.map((item) => item.slug).sort());
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('finds an alternative by slug and rejects unknown slugs', () => {
    const first = alternativeEntries[0];

    expect(first).toBeDefined();
    if (!first) return;

    expect(findAlternative(first.slug)?.name).toBe(first.name);
    expect(findAlternative('not-a-real-tool')).toBeUndefined();
  });
});
