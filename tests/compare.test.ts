import { describe, expect, it } from 'vitest';
import {
  buildCompareRows,
  compareUrl,
  COMPARE_LIMIT,
  parseCompareParam,
  toggleCompare,
  UNKNOWN_VALUE,
  type CompareTool,
} from '../src/lib/compare';
import { toCompareTool } from '../src/lib/compare-data';
import { rankedAlternativesFor } from '../src/lib/detail';
import type { Stats } from '../src/lib/stats';

const order = ['alpha', 'beta', 'gamma', 'delta'];

function tool(overrides: Partial<CompareTool> & { slug: string }): CompareTool {
  return {
    name: overrides.slug,
    website: 'https://example.com',
    license: 'MIT',
    platforms: ['web'],
    selfHostable: false,
    pricingModel: 'free',
    language: 'TypeScript',
    lastVerified: 'October 26, 2026',
    score: 50,
    scoreLabel: '50',
    ...overrides,
  };
}

const emptyStats: Stats = {
  schemaVersion: 1,
  fetchedAt: '2026-10-26T00:00:00Z',
  repositories: {},
};

describe('compare selection', () => {
  it('parses a comma-separated slug list in catalog order', () => {
    expect(parseCompareParam(null, order)).toEqual([]);
    expect(parseCompareParam('', order)).toEqual([]);
    expect(parseCompareParam('beta,alpha', order)).toEqual(['alpha', 'beta']);
  });

  it('ignores unknown and duplicate slugs', () => {
    expect(parseCompareParam('beta,not-a-tool,beta', order)).toEqual(['beta']);
  });

  it('caps a restored selection at the comparison limit', () => {
    expect(parseCompareParam('delta,gamma,beta,alpha', order)).toHaveLength(COMPARE_LIMIT);
    expect(parseCompareParam('delta,gamma,beta,alpha', order)).toEqual(['beta', 'gamma', 'delta']);
  });

  it('adds and removes a selection in catalog order', () => {
    expect(toggleCompare([], 'alpha', order)).toEqual({ selected: ['alpha'], rejected: false });
    expect(toggleCompare(['gamma'], 'alpha', order)).toEqual({
      selected: ['alpha', 'gamma'],
      rejected: false,
    });
    expect(toggleCompare(['alpha', 'beta'], 'alpha', order)).toEqual({
      selected: ['beta'],
      rejected: false,
    });
  });

  it('rejects a selection beyond the limit without changing the selection', () => {
    expect(toggleCompare(['alpha', 'beta', 'gamma'], 'delta', order)).toEqual({
      selected: ['alpha', 'beta', 'gamma'],
      rejected: true,
    });
  });

  it('writes the selection into the URL and keeps other parameters', () => {
    expect(compareUrl('https://example.com/t/alpha', ['alpha', 'beta'])).toBe(
      'https://example.com/t/alpha?compare=alpha,beta',
    );
    expect(compareUrl('https://example.com/t/alpha?q=1', ['alpha'])).toBe(
      'https://example.com/t/alpha?q=1&compare=alpha',
    );
  });

  it('removes the parameter when the selection is cleared', () => {
    expect(compareUrl('https://example.com/t/alpha?q=1&compare=alpha', [])).toBe(
      'https://example.com/t/alpha?q=1',
    );
  });
});

describe('compare rows', () => {
  it('aligns one cell per tool in a stable row order', () => {
    const tools = [tool({ slug: 'alpha' }), tool({ slug: 'beta' }), tool({ slug: 'gamma' })];
    const rows = buildCompareRows(tools);

    expect(rows.map((row) => row.label)).toEqual([
      'Ranking score',
      'Licence',
      'Self-hostable',
      'Platforms',
      'Pricing model',
      'GitHub stars',
      'Last activity',
      'Language',
      'Last verified',
    ]);

    for (const row of rows) {
      expect(row.cells.map((cell) => cell.slug)).toEqual(['alpha', 'beta', 'gamma']);
    }
  });

  it('marks the highest score as the best value', () => {
    const rows = buildCompareRows([
      tool({ slug: 'alpha', score: 41.2, scoreLabel: '41.2' }),
      tool({ slug: 'beta', score: 72.5, scoreLabel: '72.5' }),
      tool({ slug: 'gamma', score: 60, scoreLabel: '60' }),
    ]);
    const score = rows.find((row) => row.key === 'score');

    expect(score?.cells.map((cell) => cell.best)).toEqual([false, true, false]);
    expect(score?.cells[1]?.text).toBe('72.5/100');
  });

  it('marks every tool that ties for the best value', () => {
    const rows = buildCompareRows([
      tool({ slug: 'alpha', selfHostable: true }),
      tool({ slug: 'beta', selfHostable: false }),
      tool({ slug: 'gamma', selfHostable: true }),
    ]);
    const selfHostable = rows.find((row) => row.key === 'self-hostable');

    expect(selfHostable?.cells.map((cell) => cell.best)).toEqual([true, false, true]);
  });

  it('marks no best value when every value is equal', () => {
    const rows = buildCompareRows([
      tool({ slug: 'alpha', score: 50 }),
      tool({ slug: 'beta', score: 50 }),
      tool({ slug: 'gamma', score: 50 }),
    ]);

    expect(rows.flatMap((row) => row.cells).some((cell) => cell.best)).toBe(false);
  });

  it('renders missing repository data as explicit unknowns', () => {
    const rows = buildCompareRows([
      tool({ slug: 'alpha' }),
      tool({ slug: 'beta' }),
      tool({ slug: 'gamma' }),
    ]);
    const stars = rows.find((row) => row.key === 'stars');
    const activity = rows.find((row) => row.key === 'activity');

    expect(stars?.cells.every((cell) => cell.unknown && cell.text === UNKNOWN_VALUE)).toBe(true);
    expect(activity?.cells.every((cell) => cell.unknown && cell.text === UNKNOWN_VALUE)).toBe(true);
  });

  it('compares stars and activity only when every selected tool has the data', () => {
    const rows = buildCompareRows([
      tool({
        slug: 'alpha',
        stars: 900,
        starsLabel: '900',
        activity: 'Last release May 1, 2026',
        activityTime: 1,
      }),
      tool({
        slug: 'beta',
        stars: 1200,
        starsLabel: '1,200',
        activity: 'Last release June 1, 2026',
        activityTime: 2,
      }),
      tool({ slug: 'gamma' }),
    ]);

    expect(rows.find((row) => row.key === 'stars')?.cells.some((cell) => cell.best)).toBe(false);
    expect(rows.find((row) => row.key === 'activity')?.cells.some((cell) => cell.best)).toBe(false);
  });

  it('marks the most recent activity and the most-starred tool', () => {
    const rows = buildCompareRows([
      tool({
        slug: 'alpha',
        stars: 900,
        starsLabel: '900',
        activity: 'Last release May 1, 2026',
        activityTime: 1,
      }),
      tool({
        slug: 'beta',
        stars: 1200,
        starsLabel: '1,200',
        activity: 'Last release June 1, 2026',
        activityTime: 2,
      }),
      tool({
        slug: 'gamma',
        stars: 200,
        starsLabel: '200',
        activity: 'Last release July 1, 2026',
        activityTime: 3,
      }),
    ]);

    expect(rows.find((row) => row.key === 'stars')?.cells.map((cell) => cell.best)).toEqual([
      false,
      true,
      false,
    ]);
    expect(rows.find((row) => row.key === 'activity')?.cells.map((cell) => cell.best)).toEqual([
      false,
      false,
      true,
    ]);
  });

  it('treats an empty value as an explicit unknown', () => {
    const rows = buildCompareRows([
      tool({ slug: 'alpha', license: '' }),
      tool({ slug: 'beta', license: 'MIT' }),
    ]);
    const licence = rows.find((row) => row.key === 'licence');

    expect(licence?.cells[0]).toMatchObject({ text: UNKNOWN_VALUE, unknown: true });
    expect(licence?.cells[1]).toMatchObject({ text: 'MIT', unknown: false });
  });
});

describe('compare tool mapping', () => {
  it('carries formatted repository data for the comparison table', () => {
    const stats: Stats = {
      ...emptyStats,
      repositories: {
        gimp: {
          status: 'ok',
          repo: 'https://gitlab.gnome.org/GNOME/gimp',
          stars: 5_000,
          license: 'GPL-3.0',
          pushedAt: '2026-10-25T00:00:00Z',
          archived: false,
          latestRelease: { tag: '3.0.0', publishedAt: '2026-10-20T00:00:00Z' },
        },
      },
    };
    const gimp = rankedAlternativesFor('adobe-photoshop', stats).find(
      (item) => item.entry.slug === 'gimp',
    );

    expect(gimp).toBeDefined();
    if (!gimp) return;

    const mapped = toCompareTool(gimp);

    expect(mapped.stars).toBe(5_000);
    expect(mapped.starsLabel).toBe('5,000');
    expect(mapped.activity).toBe('Last release October 20, 2026');
    expect(mapped.activityTime).toBe(Date.parse('2026-10-20T00:00:00Z'));
    expect(mapped.lastVerified).toContain('2026');
  });

  it('leaves repository fields out when the stats are missing', () => {
    const photopea = rankedAlternativesFor('adobe-photoshop', emptyStats).find(
      (item) => item.entry.slug === 'photopea',
    );

    expect(photopea).toBeDefined();
    if (!photopea) return;

    const mapped = toCompareTool(photopea);

    expect(mapped.stars).toBeUndefined();
    expect(mapped.starsLabel).toBeUndefined();
    expect(mapped.activity).toBeUndefined();
    expect(mapped.activityTime).toBeUndefined();
  });
});
