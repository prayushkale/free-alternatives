import { describe, expect, it } from 'vitest';
import {
  activeFilterCount,
  applyBrowseState,
  browseUrl,
  DEFAULT_BROWSE_STATE,
  parseBrowseState,
  type BrowseState,
  type BrowsableAlternative,
} from '../src/lib/browse';
import { RANKING_FACTORS, type RankingFactor } from '../src/lib/ranking.config';
import type { RankingResult } from '../src/lib/ranking';

type ToolOverrides = {
  slug: string;
  name?: string;
  license?: string;
  platforms?: BrowsableAlternative['entry']['platforms'];
  selfHostable?: boolean;
  pricingModel?: BrowsableAlternative['entry']['pricingModel'];
  score?: number;
  activity?: number | null;
  popularity?: number | null;
  openness?: number | null;
};

function ranking(
  score: number,
  ratios: Partial<Record<RankingFactor, number | null>>,
): RankingResult {
  return {
    slug: 'tool',
    name: 'Tool',
    score,
    breakdown: RANKING_FACTORS.map((factor: RankingFactor) => {
      const ratio = ratios[factor];
      const available = ratio !== undefined && ratio !== null;

      return {
        factor,
        available,
        weight: available ? 20 : 0,
        ratio: available ? ratio : 0,
        score: 0,
        reason: '',
      };
    }),
  };
}

function tool(overrides: ToolOverrides): BrowsableAlternative {
  const {
    slug,
    name = slug,
    license = 'MIT',
    platforms = ['linux'],
    selfHostable = true,
    pricingModel = 'free',
    score = 50,
    activity = 1,
    popularity = 1,
    openness = 1,
  } = overrides;

  return {
    entry: { slug, name, license, platforms, selfHostable, pricingModel },
    ranking: ranking(score, { activity, traction: popularity, openness }),
  };
}

function slugs(items: readonly BrowsableAlternative[]): string[] {
  return items.map((item) => item.entry.slug);
}

function state(overrides: Partial<BrowseState> = {}): BrowseState {
  return { ...DEFAULT_BROWSE_STATE, ...overrides };
}

describe('browse state parsing', () => {
  it('defaults to the overall score with no filters', () => {
    expect(parseBrowseState('')).toEqual(DEFAULT_BROWSE_STATE);
    expect(DEFAULT_BROWSE_STATE.sort).toBe('overall');
  });

  it('reads every sort and filter from the query string', () => {
    const parsed = parseBrowseState(
      '?sort=activity&platform=linux,macos&license=free-tier&self-hosted=no&pricing=freemium,open-core',
    );

    expect(parsed).toEqual({
      sort: 'activity',
      platforms: ['macos', 'linux'],
      license: 'free-tier',
      selfHostable: false,
      pricing: ['freemium', 'open-core'],
    });
  });

  it('ignores unknown values instead of throwing', () => {
    const parsed = parseBrowseState(
      '?sort=fastest&platform=linux,solaris&license=weird&self-hosted=maybe&pricing=free,nonsense',
    );

    expect(parsed).toEqual(state({ platforms: ['linux'], pricing: ['free'] }));
  });

  it('deduplicates repeated values', () => {
    expect(parseBrowseState('?platform=linux,linux&pricing=free,free').platforms).toEqual([
      'linux',
    ]);
    expect(parseBrowseState('?pricing=free,free').pricing).toEqual(['free']);
  });
});

describe('browse filtering', () => {
  const tools = [
    tool({
      slug: 'open-linux',
      license: 'GPL-3.0',
      platforms: ['linux', 'windows'],
      selfHostable: true,
      pricingModel: 'free',
      score: 70,
    }),
    tool({
      slug: 'free-tier-web',
      name: 'Free tier web',
      license: 'Free tier',
      platforms: ['web'],
      selfHostable: false,
      pricingModel: 'freemium',
      score: 60,
    }),
    tool({
      slug: 'mac-only',
      name: 'Mac only',
      license: 'Proprietary',
      platforms: ['macos'],
      selfHostable: false,
      pricingModel: 'paid-support',
      score: 50,
    }),
  ];

  it('returns everything in overall order when no filter is set', () => {
    const visible = applyBrowseState(tools, DEFAULT_BROWSE_STATE);

    expect(visible).toHaveLength(3);
    expect(slugs(visible)).toEqual(['open-linux', 'free-tier-web', 'mac-only']);
  });

  it('combines filters with AND across categories', () => {
    const visible = applyBrowseState(
      tools,
      state({
        platforms: ['linux', 'web'],
        license: 'free-tier',
        selfHostable: false,
        pricing: ['freemium'],
      }),
    );

    expect(slugs(visible)).toEqual(['free-tier-web']);
  });

  it('treats several values inside one filter as OR', () => {
    const visible = applyBrowseState(tools, state({ platforms: ['macos', 'web'] }));

    expect(slugs(visible)).toEqual(['free-tier-web', 'mac-only']);
  });

  it('filters by self-hostability in both directions', () => {
    expect(slugs(applyBrowseState(tools, state({ selfHostable: true })))).toEqual(['open-linux']);
    expect(slugs(applyBrowseState(tools, state({ selfHostable: false })))).toEqual([
      'free-tier-web',
      'mac-only',
    ]);
  });

  it('returns an empty list when the combination matches nothing', () => {
    expect(applyBrowseState(tools, state({ platforms: ['macos'], license: 'open' }))).toHaveLength(
      0,
    );
  });

  it('does not mutate the input order', () => {
    const original = slugs(tools);

    applyBrowseState(tools, state({ sort: 'license' }));

    expect(slugs(tools)).toEqual(original);
  });
});

describe('browse sorting', () => {
  const tools = [
    tool({
      slug: 'steady',
      name: 'Steady',
      score: 70,
      activity: 0.4,
      popularity: 0.2,
      openness: 0.5,
    }),
    tool({ slug: 'fresh', name: 'Fresh', score: 60, activity: 1, popularity: 0.1, openness: 0.9 }),
    tool({
      slug: 'popular',
      name: 'Popular',
      score: 65,
      activity: 0.6,
      popularity: 1,
      openness: 0.1,
    }),
    tool({
      slug: 'unknown',
      name: 'Unknown',
      score: 90,
      activity: null,
      popularity: null,
      openness: null,
    }),
  ];

  it('sorts by overall score descending by default', () => {
    expect(slugs(applyBrowseState(tools, DEFAULT_BROWSE_STATE))).toEqual([
      'unknown',
      'steady',
      'popular',
      'fresh',
    ]);
  });

  it('sorts by activity and puts missing activity last', () => {
    expect(slugs(applyBrowseState(tools, state({ sort: 'activity' })))).toEqual([
      'fresh',
      'popular',
      'steady',
      'unknown',
    ]);
  });

  it('sorts by popularity and puts missing popularity last', () => {
    expect(slugs(applyBrowseState(tools, state({ sort: 'popularity' })))).toEqual([
      'popular',
      'steady',
      'fresh',
      'unknown',
    ]);
  });

  it('sorts by licence type and then licence name', () => {
    const licensed = [
      tool({ slug: 'free-tier', name: 'Free tier', license: 'Free tier', score: 99 }),
      tool({ slug: 'source', name: 'Source', license: 'Sustainable Use', score: 80 }),
      tool({ slug: 'gpl', name: 'GPL', license: 'GPL-3.0', score: 40 }),
      tool({ slug: 'apache', name: 'Apache', license: 'Apache-2.0', score: 30 }),
      tool({ slug: 'unknown', name: 'Unknown', license: 'Custom', score: 100 }),
    ];

    expect(slugs(applyBrowseState(licensed, state({ sort: 'license' })))).toEqual([
      'apache',
      'gpl',
      'source',
      'free-tier',
      'unknown',
    ]);
  });

  it('breaks ties on the overall score and then the name', () => {
    const tied = [
      tool({ slug: 'zulu', name: 'Same', score: 80, activity: 0.5 }),
      tool({ slug: 'alpha', name: 'Same', score: 80, activity: 0.5 }),
      tool({ slug: 'beta', name: 'Better', score: 80, activity: 0.5 }),
      tool({ slug: 'higher', name: 'Higher', score: 90, activity: 0.5 }),
    ];

    expect(slugs(applyBrowseState(tied, state({ sort: 'activity' })))).toEqual([
      'higher',
      'beta',
      'alpha',
      'zulu',
    ]);
  });
});

describe('browse URLs', () => {
  it('omits defaults and keeps unrelated parameters', () => {
    const url = browseUrl('https://example.test/t/photoshop?compare=gimp,krita#alternatives', {
      ...DEFAULT_BROWSE_STATE,
    });

    expect(url).toBe('https://example.test/t/photoshop?compare=gimp,krita#alternatives');
  });

  it('writes the sort and every active filter', () => {
    const url = new URL(
      browseUrl('https://example.test/t/photoshop', {
        sort: 'popularity',
        platforms: ['web', 'linux'],
        license: 'open',
        selfHostable: true,
        pricing: ['free', 'open-core'],
      }),
    );

    expect(url.searchParams.get('sort')).toBe('popularity');
    expect(url.searchParams.get('platform')).toBe('web,linux');
    expect(url.searchParams.get('license')).toBe('open');
    expect(url.searchParams.get('self-hosted')).toBe('yes');
    expect(url.searchParams.get('pricing')).toBe('free,open-core');
    expect(url.toString()).not.toContain('%2C');
  });

  it('round-trips the parsed state', () => {
    const original = state({
      sort: 'license',
      platforms: ['macos', 'android'],
      license: 'source-available',
      selfHostable: false,
      pricing: ['paid-support'],
    });

    expect(
      parseBrowseState(new URL(browseUrl('https://example.test/t/x', original)).search),
    ).toEqual(original);
  });

  it('removes filter parameters when the state is reset', () => {
    const url = new URL(
      browseUrl('https://example.test/t/x?sort=activity&platform=linux&license=open', {
        ...DEFAULT_BROWSE_STATE,
        sort: 'activity',
      }),
    );

    expect(url.searchParams.get('sort')).toBe('activity');
    expect(url.searchParams.has('platform')).toBe(false);
    expect(url.searchParams.has('license')).toBe(false);
  });
});

describe('active filter count', () => {
  it('counts filter groups, not selected values', () => {
    expect(activeFilterCount(DEFAULT_BROWSE_STATE)).toBe(0);
    expect(
      activeFilterCount(state({ platforms: ['linux', 'web'], pricing: ['free', 'freemium'] })),
    ).toBe(2);
    expect(
      activeFilterCount(
        state({ platforms: ['linux'], license: 'open', selfHostable: false, pricing: ['free'] }),
      ),
    ).toBe(4);
  });
});
