import { describe, expect, it } from 'vitest';
import { alternativeEntries, catalog } from '../src/lib/catalog';
import { findAlternative, findPaidTool, toolStaticParams } from '../src/lib/routes';

describe('tool routes', () => {
  it('generates exactly one static route per paid tool and per alternative', () => {
    const params = toolStaticParams();
    const slugs = params.map((param) => param.slug);

    expect(params).toHaveLength(catalog.paidTools.length + alternativeEntries.length);
    expect(new Set(slugs).size).toBe(slugs.length);

    for (const paidTool of catalog.paidTools) {
      expect(slugs).toContain(paidTool.slug);
    }

    for (const alternative of alternativeEntries) {
      expect(slugs).toContain(alternative.slug);
    }
  });

  it('finds a paid tool by slug and rejects unknown slugs', () => {
    const first = catalog.paidTools[0];

    expect(first).toBeDefined();
    if (!first) return;

    expect(findPaidTool(first.slug)?.name).toBe(first.name);
    expect(findPaidTool('not-a-real-tool')).toBeUndefined();
  });

  it('finds an alternative by slug and rejects unknown slugs', () => {
    const first = alternativeEntries[0];

    expect(first).toBeDefined();
    if (!first) return;

    expect(findAlternative(first.slug)?.name).toBe(first.name);
    expect(findAlternative('not-a-real-tool')).toBeUndefined();
  });
});
