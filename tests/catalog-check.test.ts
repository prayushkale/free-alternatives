import { describe, expect, it } from 'vitest';
import {
  buildStaticReport,
  collectOutboundLinks,
  renderMarkdownReport,
  renderTextReport,
} from '../src/lib/catalog-check.ts';
import type { LinkReport } from '../src/lib/link-check.ts';

type RawCatalog = {
  schemaVersion: number;
  updatedAt: string;
  paidTools: Array<Record<string, unknown>>;
  alternatives: Array<Record<string, unknown>>;
};

const TODAY = '2026-10-26';

function baseCatalog(): RawCatalog {
  return {
    schemaVersion: 3,
    updatedAt: TODAY,
    paidTools: [
      {
        slug: 'figma',
        name: 'Figma',
        aliases: [],
        category: 'design',
        vendor: 'Figma, Inc.',
        pricing: { amount: '$16/mo', currency: 'USD' },
        description: 'Collaborative interface design tool for product teams.',
      },
    ],
    alternatives: [
      {
        slug: 'penpot',
        name: 'Penpot',
        website: 'https://penpot.app',
        repo: 'https://github.com/penpot/penpot',
        license: 'MPL-2.0',
        platforms: ['web'],
        selfHostable: true,
        pricingModel: 'free',
        language: 'Clojure',
        description: 'Open-source design tool for product teams.',
        sourceUrl: 'https://penpot.app',
        verifiedAt: '2026-10-01',
        replaces: ['figma'],
        featured: true,
      },
    ],
  };
}

function paidTool(catalog: RawCatalog, index: number): Record<string, unknown> {
  const tool = catalog.paidTools[index];

  if (!tool) {
    throw new Error(`Fixture has no paid tool at ${index}`);
  }

  return tool;
}

function alternative(catalog: RawCatalog, index: number): Record<string, unknown> {
  const value = catalog.alternatives[index];

  if (!value) {
    throw new Error(`Fixture has no alternative at ${index}`);
  }

  return value;
}

function addSecondAlternative(catalog: RawCatalog): void {
  catalog.alternatives.push({
    ...alternative(catalog, 0),
    slug: 'second-design-tool',
    name: 'Second Design Tool',
    website: 'https://second.example',
    repo: 'https://github.com/example/second',
    sourceUrl: 'https://second.example',
  });
}

describe('buildStaticReport', () => {
  it('passes a fresh catalog with complete provenance and two alternatives', () => {
    const catalog = baseCatalog();
    addSecondAlternative(catalog);

    const report = buildStaticReport(catalog, { today: TODAY });

    expect(report.pass).toBe(true);
    expect(report.schema).toEqual([]);
    expect(report.duplicates).toEqual([]);
    expect(report.provenance).toEqual([]);
    expect(report.stale).toEqual([]);
    expect(report.coverage).toEqual([]);
  });

  it('reports a missing source url against the alternative and field', () => {
    const catalog = baseCatalog();
    Reflect.deleteProperty(alternative(catalog, 0), 'sourceUrl');

    const report = buildStaticReport(catalog, { today: TODAY });

    expect(report.pass).toBe(false);
    expect(report.provenance).toContainEqual(
      expect.objectContaining({
        entry: 'alternatives[0] (penpot)',
        field: 'sourceUrl',
      }),
    );
    expect(report.schema.some((issue) => issue.field === 'sourceUrl')).toBe(false);
  });

  it('reports a missing verified date against the alternative and field', () => {
    const catalog = baseCatalog();
    Reflect.deleteProperty(alternative(catalog, 0), 'verifiedAt');

    const report = buildStaticReport(catalog, { today: TODAY });

    expect(report.pass).toBe(false);
    expect(report.provenance).toContainEqual(
      expect.objectContaining({
        entry: 'alternatives[0] (penpot)',
        field: 'verifiedAt',
      }),
    );
  });

  it('reports a schema violation against the offending entry and field', () => {
    const catalog = baseCatalog();
    alternative(catalog, 0).website = 'http://penpot.app';

    const report = buildStaticReport(catalog, { today: TODAY });

    expect(report.pass).toBe(false);
    expect(report.schema).toContainEqual(
      expect.objectContaining({
        entry: 'alternatives[0] (penpot)',
        field: 'website',
      }),
    );
  });

  it('names the exact field for an unknown key', () => {
    const catalog = baseCatalog();
    alternative(catalog, 0).sourceURL = 'https://penpot.app';

    const report = buildStaticReport(catalog, { today: TODAY });

    expect(report.pass).toBe(false);
    expect(report.schema).toContainEqual(
      expect.objectContaining({
        entry: 'alternatives[0] (penpot)',
        field: 'sourceURL',
      }),
    );
  });

  it('names an unknown root key against the catalog', () => {
    const catalog = baseCatalog();
    Object.assign(catalog, { extra: true });

    const report = buildStaticReport(catalog, { today: TODAY });

    expect(report.pass).toBe(false);
    expect(report.schema).toContainEqual(
      expect.objectContaining({
        entry: 'catalog',
        field: 'extra',
      }),
    );
  });

  it('reports a duplicate paid tool slug against the later entry', () => {
    const catalog = baseCatalog();
    catalog.paidTools.push({ ...paidTool(catalog, 0), name: 'Figma Copy' });

    const report = buildStaticReport(catalog, { today: TODAY });

    expect(report.pass).toBe(false);
    expect(report.duplicates).toContainEqual(
      expect.objectContaining({
        entry: 'paidTools[1] (figma)',
        field: 'slug',
      }),
    );
  });

  it('reports a duplicate alternative slug against the later entry', () => {
    const catalog = baseCatalog();
    addSecondAlternative(catalog);
    alternative(catalog, 1).slug = 'penpot';

    const report = buildStaticReport(catalog, { today: TODAY });

    expect(report.pass).toBe(false);
    expect(report.duplicates).toContainEqual(
      expect.objectContaining({
        entry: 'alternatives[1] (penpot)',
        field: 'slug',
      }),
    );
  });

  it('does not mark an entry at exactly 180 days as stale', () => {
    const catalog = baseCatalog();
    alternative(catalog, 0).verifiedAt = '2026-04-29';

    const report = buildStaticReport(catalog, { today: TODAY, staleDays: 180 });

    expect(report.stale).toEqual([]);
  });

  it('reports an entry older than 180 days as stale without failing the report', () => {
    const catalog = baseCatalog();
    alternative(catalog, 0).verifiedAt = '2026-04-28';

    const report = buildStaticReport(catalog, { today: TODAY, staleDays: 180 });

    expect(report.stale).toContainEqual(
      expect.objectContaining({
        entry: 'alternatives[0] (penpot)',
        field: 'verifiedAt',
      }),
    );
    expect(report.stale[0]?.message).toContain('181 days');
    expect(report.pass).toBe(true);
  });

  it('reports an unparsable verified date as a staleness problem', () => {
    const catalog = baseCatalog();
    alternative(catalog, 0).verifiedAt = '2026-13-01';

    const report = buildStaticReport(catalog, { today: TODAY });

    expect(report.stale).toContainEqual(
      expect.objectContaining({
        entry: 'alternatives[0] (penpot)',
        field: 'verifiedAt',
      }),
    );
    expect(report.stale[0]?.message.toLowerCase()).toContain('invalid');
  });

  it('reports a paid tool with fewer than two alternatives as a coverage warning', () => {
    const report = buildStaticReport(baseCatalog(), { today: TODAY, minAlternatives: 2 });

    expect(report.coverage).toContainEqual(
      expect.objectContaining({
        entry: 'paidTools[0] (figma)',
        field: 'alternatives',
      }),
    );
    expect(report.coverage[0]?.message).toContain('1');
    expect(report.pass).toBe(true);
  });
});

describe('collectOutboundLinks', () => {
  it('names every entry and field that carries an outbound url', () => {
    const links = collectOutboundLinks(baseCatalog());

    expect(links).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          url: 'https://penpot.app',
          entry: 'alternatives[0] (penpot)',
          field: 'website',
        }),
        expect.objectContaining({
          url: 'https://penpot.app',
          entry: 'alternatives[0] (penpot)',
          field: 'sourceUrl',
        }),
        expect.objectContaining({
          url: 'https://github.com/penpot/penpot',
          entry: 'alternatives[0] (penpot)',
          field: 'repo',
        }),
      ]),
    );
  });

  it('counts unique urls in the report', () => {
    const report = buildStaticReport(baseCatalog(), { today: TODAY });

    expect(report.outboundLinkCount).toBe(2);
  });
});

describe('report rendering', () => {
  it('names the offending entry and field in the text report', () => {
    const catalog = baseCatalog();
    Reflect.deleteProperty(alternative(catalog, 0), 'sourceUrl');

    const text = renderTextReport(buildStaticReport(catalog, { today: TODAY }));

    expect(text).toContain('alternatives[0] (penpot)');
    expect(text).toContain('sourceUrl');
    expect(text).toContain('Result: FAIL');
  });

  it('names the offending entry and field in the markdown report', () => {
    const catalog = baseCatalog();
    Reflect.deleteProperty(alternative(catalog, 0), 'sourceUrl');

    const markdown = renderMarkdownReport(buildStaticReport(catalog, { today: TODAY }));

    expect(markdown).toContain('| alternatives[0] (penpot) | sourceUrl |');
  });

  it('shows a passing result for a clean catalog', () => {
    const catalog = baseCatalog();
    addSecondAlternative(catalog);

    const text = renderTextReport(buildStaticReport(catalog, { today: TODAY }));

    expect(text).toContain('Result: PASS');
  });

  it('reports staleness as a count plus the oldest entries', () => {
    const catalog = baseCatalog();

    for (let index = 0; index < 12; index += 1) {
      const day = String(index + 1).padStart(2, '0');
      catalog.alternatives.push({
        ...alternative(catalog, 0),
        slug: `stale-${index}`,
        name: `Stale ${index}`,
        website: `https://stale-${index}.example`,
        sourceUrl: `https://stale-${index}.example`,
        verifiedAt: `2025-01-${day}`,
      });
    }

    const report = buildStaticReport(catalog, { today: TODAY });
    const text = renderTextReport(report);

    expect(report.stale).toHaveLength(12);
    expect(text).toContain('Staleness (verified more than 180 days ago): 12');
    expect(text).toContain('alternatives[1] (stale-0) · verifiedAt');
    expect(text).toContain('… and 2 more');
  });

  it('lists skipped links with their entry and field', () => {
    const links: LinkReport = {
      total: 2,
      checked: 2,
      ok: 0,
      dead: 1,
      blocked: 0,
      skipped: 1,
      allowed: 0,
      maxDead: 0,
      pass: false,
      failures: [
        {
          url: 'https://dead.example',
          status: 404,
          detail: 'HTTP 404',
          occurrences: [
            { url: 'https://dead.example', entry: 'alternatives[0] (penpot)', field: 'website' },
          ],
        },
      ],
      skippedLinks: [
        {
          url: 'https://slow.example',
          status: null,
          detail: 'timeout',
          occurrences: [
            { url: 'https://slow.example', entry: 'alternatives[0] (penpot)', field: 'repo' },
          ],
        },
      ],
      blockedHosts: [],
      allowedHosts: [],
    };

    const markdown = renderMarkdownReport(
      buildStaticReport(baseCatalog(), { today: TODAY }),
      links,
    );
    const text = renderTextReport(buildStaticReport(baseCatalog(), { today: TODAY }), links);

    expect(markdown).toContain('### Skipped links');
    expect(markdown).toContain('| alternatives[0] (penpot) | repo |');
    expect(markdown).toContain('timeout');
    expect(text).toContain('SKIP  alternatives[0] (penpot) · repo');
  });
});
