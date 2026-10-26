import { describe, expect, it } from 'vitest';
import { RANKING_CONFIG, type RankingFactor } from '../src/lib/ranking.config';
import {
  rankAlternatives,
  scoreAlternative,
  type RankingInput,
  type RankingResult,
} from '../src/lib/ranking';
import type { RepositoryStats } from '../src/lib/stats';

const AS_OF = '2026-10-26';
const MILLISECONDS_PER_DAY = 86_400_000;

type OkRepositoryStats = Extract<RepositoryStats, { status: 'ok' }>;

function isoDaysBefore(days: number): string {
  return new Date(Date.parse(`${AS_OF}T00:00:00Z`) - days * MILLISECONDS_PER_DAY).toISOString();
}

function okRepo(overrides: Partial<OkRepositoryStats> = {}): RepositoryStats {
  return {
    status: 'ok',
    repo: 'https://github.com/example/tool',
    stars: 50_000,
    license: 'MIT',
    pushedAt: isoDaysBefore(1),
    archived: false,
    latestRelease: null,
    ...overrides,
  };
}

function rankingInput(overrides: Partial<RankingInput> = {}): RankingInput {
  return {
    slug: 'tool',
    name: 'Tool',
    license: 'MIT',
    selfHostable: true,
    pricingModel: 'free',
    capabilities: ['sync'],
    covers: ['sync'],
    repo: okRepo(),
    asOf: AS_OF,
    ...overrides,
  };
}

function factor(result: RankingResult, name: RankingFactor) {
  const found = result.breakdown.find((item) => item.factor === name);

  if (!found) {
    throw new Error(`Result has no "${name}" factor`);
  }

  return found;
}

describe('ranking engine', () => {
  it('scores the best case at 100', () => {
    const result = scoreAlternative(rankingInput());

    expect(result.score).toBe(100);
    expect(result.breakdown.map((item) => item.factor)).toEqual([
      'openness',
      'activity',
      'traction',
      'coverage',
      'cost',
    ]);
  });

  it('scores the worst case low but never below zero', () => {
    const result = scoreAlternative(
      rankingInput({
        license: 'Free tier',
        selfHostable: false,
        pricingModel: 'freemium',
        capabilities: ['sync'],
        covers: [],
        repo: okRepo({ stars: 0, pushedAt: isoDaysBefore(2_000), archived: true }),
      }),
    );

    expect(result.score).toBe(8.5);
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThan(20);
  });

  it('returns a per-factor breakdown whose points sum exactly to the total', () => {
    for (const input of [
      rankingInput(),
      rankingInput({ license: 'Fair Use', selfHostable: false, pricingModel: 'freemium' }),
      rankingInput({ repo: undefined }),
      rankingInput({ capabilities: undefined, covers: undefined }),
    ]) {
      const result = scoreAlternative(input);
      const total = result.breakdown.reduce((sum, item) => sum + item.score, 0);

      expect(total).toBe(result.score);

      for (const item of result.breakdown) {
        expect(item.ratio).toBeGreaterThanOrEqual(0);
        expect(item.ratio).toBeLessThanOrEqual(1);
        expect(item.score).toBeGreaterThanOrEqual(0);
        expect(item.score).toBeLessThanOrEqual(item.weight);
      }
    }
  });

  it('uses the config weights directly when every factor is available', () => {
    const result = scoreAlternative(rankingInput());

    for (const item of result.breakdown) {
      expect(item.available).toBe(true);
      expect(item.weight).toBe(RANKING_CONFIG.weights[item.factor]);
    }

    expect(result.breakdown.reduce((sum, item) => sum + item.weight, 0)).toBe(100);
  });

  it('is deterministic for fixed inputs', () => {
    const inputs = [
      rankingInput({ slug: 'alpha', name: 'Alpha' }),
      rankingInput({ slug: 'beta', name: 'Beta', repo: undefined }),
      rankingInput({ slug: 'gamma', name: 'Gamma', license: 'GPL-3.0' }),
    ];

    expect(rankAlternatives(inputs)).toEqual(rankAlternatives(inputs));
    expect(scoreAlternative(inputs[0] as RankingInput)).toEqual(
      scoreAlternative(inputs[0] as RankingInput),
    );
  });

  it('breaks ties alphabetically and then by slug', () => {
    const ranked = rankAlternatives([
      rankingInput({ slug: 'beta', name: 'Beta' }),
      rankingInput({ slug: 'alpha', name: 'Alpha' }),
      rankingInput({ slug: 'zulu', name: 'Same' }),
      rankingInput({ slug: 'alpha-two', name: 'Same' }),
    ]);

    expect(ranked.map((item) => item.slug)).toEqual(['alpha', 'beta', 'alpha-two', 'zulu']);
  });

  it('changes ordering when only the weights change', () => {
    const openSource = rankingInput({
      slug: 'open-source',
      name: 'Open source',
      license: 'MIT',
      selfHostable: true,
      pricingModel: 'freemium',
      capabilities: ['sync'],
      covers: [],
      repo: okRepo({ stars: 0 }),
    });
    const popular = rankingInput({
      slug: 'popular',
      name: 'Popular',
      license: 'Free tier',
      selfHostable: false,
      pricingModel: 'freemium',
      capabilities: ['sync'],
      covers: [],
      repo: okRepo({ stars: 50_000 }),
    });

    const byDefault = rankAlternatives([openSource, popular]);
    const tractionOnly = rankAlternatives([openSource, popular], {
      ...RANKING_CONFIG,
      weights: { openness: 0, activity: 0, traction: 100, coverage: 0, cost: 0 },
    });

    expect(byDefault.map((item) => item.slug)).toEqual(['open-source', 'popular']);
    expect(tractionOnly.map((item) => item.slug)).toEqual(['popular', 'open-source']);
  });

  it('renormalises the remaining weights when repository metadata is missing', () => {
    const result = scoreAlternative(rankingInput({ repo: undefined }));

    const activity = factor(result, 'activity');
    const traction = factor(result, 'traction');
    const openness = factor(result, 'openness');
    const coverage = factor(result, 'coverage');
    const cost = factor(result, 'cost');

    expect(activity.available).toBe(false);
    expect(traction.available).toBe(false);
    expect(activity.weight).toBe(0);
    expect(traction.weight).toBe(0);
    expect(activity.score).toBe(0);
    expect(traction.score).toBe(0);
    expect(activity.reason).toContain('No repository metadata');
    expect(traction.reason).toContain('No repository metadata');

    for (const item of [openness, coverage, cost]) {
      expect(item.available).toBe(true);
    }

    const availableWeight = [openness, coverage, cost].reduce((sum, item) => sum + item.weight, 0);
    expect(availableWeight).toBeCloseTo(100, 2);
    expect(openness.weight).toBeCloseTo((25 / 55) * 100, 2);
    expect(result.score).toBeGreaterThan(99);
    expect(result.score).toBeLessThanOrEqual(100);
    expect(result.breakdown.reduce((sum, item) => sum + item.score, 0)).toBe(result.score);
  });

  it('scores only openness and cost when no repository or capability data exists', () => {
    const result = scoreAlternative(
      rankingInput({ repo: undefined, capabilities: undefined, covers: undefined }),
    );

    expect(factor(result, 'activity').available).toBe(false);
    expect(factor(result, 'traction').available).toBe(false);
    expect(factor(result, 'coverage').available).toBe(false);

    const openness = factor(result, 'openness');
    const cost = factor(result, 'cost');
    expect(openness.available).toBe(true);
    expect(cost.available).toBe(true);
    expect(openness.weight).toBeCloseTo((25 / 35) * 100, 2);
    expect(cost.weight).toBeCloseTo((10 / 35) * 100, 2);
    expect(result.score).toBeCloseTo(100, 2);
    expect(result.breakdown.reduce((sum, item) => sum + item.score, 0)).toBe(result.score);
  });

  it('treats failed or skipped repository records as missing metadata', () => {
    for (const repo of [
      { status: 'skipped', repo: 'https://gitlab.com/example/tool', reason: 'not-github' },
      { status: 'error', repo: 'https://github.com/example/tool', reason: 'not-found' },
    ] as const) {
      const result = scoreAlternative(rankingInput({ repo }));

      expect(factor(result, 'activity').available).toBe(false);
      expect(factor(result, 'traction').available).toBe(false);
      expect(factor(result, 'activity').weight).toBe(0);
      expect(factor(result, 'traction').weight).toBe(0);
    }
  });

  it('scores activity from the most recent push or release', () => {
    const fresh = scoreAlternative(rankingInput({ repo: okRepo({ pushedAt: isoDaysBefore(30) }) }));
    const stale = scoreAlternative(
      rankingInput({ repo: okRepo({ pushedAt: isoDaysBefore(800) }) }),
    );
    const midway = scoreAlternative(
      rankingInput({ repo: okRepo({ pushedAt: isoDaysBefore(410) }) }),
    );
    const releaseOnly = scoreAlternative(
      rankingInput({
        repo: okRepo({
          pushedAt: null,
          latestRelease: { tag: 'v1.0.0', publishedAt: isoDaysBefore(30) },
        }),
      }),
    );

    expect(factor(fresh, 'activity').ratio).toBe(1);
    expect(factor(stale, 'activity').ratio).toBe(0);
    expect(factor(midway, 'activity').ratio).toBeCloseTo(0.5, 2);
    expect(factor(releaseOnly, 'activity').ratio).toBe(1);
  });

  it('caps archived repositories in the activity and traction factors', () => {
    const active = scoreAlternative(rankingInput());
    const archived = scoreAlternative(
      rankingInput({ repo: okRepo({ stars: 50_000, archived: true }) }),
    );

    expect(factor(active, 'activity').ratio).toBe(1);
    expect(factor(archived, 'activity').ratio).toBe(RANKING_CONFIG.activity.archivedRatio);
    expect(factor(active, 'traction').ratio).toBe(1);
    expect(factor(archived, 'traction').ratio).toBe(RANKING_CONFIG.traction.archivedMultiplier);
  });

  it('scales traction logarithmically and floors it at zero', () => {
    const none = scoreAlternative(rankingInput({ repo: okRepo({ stars: 0 }) }));
    const some = scoreAlternative(rankingInput({ repo: okRepo({ stars: 1_000 }) }));
    const capped = scoreAlternative(rankingInput({ repo: okRepo({ stars: 50_000 }) }));
    const beyondCap = scoreAlternative(rankingInput({ repo: okRepo({ stars: 500_000 }) }));

    expect(factor(none, 'traction').ratio).toBe(0);
    expect(factor(some, 'traction').ratio).toBeGreaterThan(0.6);
    expect(factor(some, 'traction').ratio).toBeLessThan(0.7);
    expect(factor(capped, 'traction').ratio).toBe(1);
    expect(factor(beyondCap, 'traction').ratio).toBe(1);
  });

  it('scores coverage from curated capabilities when both sides are present', () => {
    const result = scoreAlternative(
      rankingInput({
        capabilities: ['sync', 'offline', 'export', 'plugins'],
        covers: ['sync', 'Offline', 'plugins'],
      }),
    );

    expect(factor(result, 'coverage').ratio).toBe(0.75);
    expect(factor(result, 'coverage').score).toBe(15);
    expect(factor(result, 'coverage').reason).toContain('3 of 4');
  });

  it('ranks a full-coverage alternative above a lookalike that covers less', () => {
    const shared = {
      name: 'Same tool',
      license: 'MIT' as const,
      selfHostable: true,
      pricingModel: 'free' as const,
      capabilities: ['sync', 'offline', 'export'],
      repo: okRepo(),
    };
    const full = rankingInput({
      ...shared,
      slug: 'full-coverage',
      covers: ['sync', 'offline', 'export'],
    });
    const partial = rankingInput({ ...shared, slug: 'partial-coverage', covers: ['sync'] });
    const fullResult = scoreAlternative(full);
    const partialResult = scoreAlternative(partial);

    expect(factor(fullResult, 'coverage').ratio).toBe(1);
    expect(factor(partialResult, 'coverage').ratio).toBeCloseTo(1 / 3, 4);
    expect(fullResult.score).toBeGreaterThan(partialResult.score);
    expect(rankAlternatives([partial, full]).map((item) => item.slug)).toEqual([
      'full-coverage',
      'partial-coverage',
    ]);
  });

  it('marks coverage unavailable when capabilities are not curated', () => {
    const noAlternativeTags = scoreAlternative(rankingInput({ covers: undefined }));
    const noPaidTags = scoreAlternative(rankingInput({ capabilities: undefined }));
    const emptyPaidTags = scoreAlternative(rankingInput({ capabilities: [] }));

    for (const result of [noAlternativeTags, noPaidTags, emptyPaidTags]) {
      const coverage = factor(result, 'coverage');

      expect(coverage.available).toBe(false);
      expect(coverage.weight).toBe(0);
      expect(coverage.score).toBe(0);
      expect(coverage.reason).toContain('not enough data');
    }

    expect(factor(noAlternativeTags, 'coverage').reason).toContain('alternative capabilities');
    expect(factor(noPaidTags, 'coverage').reason).toContain('paid-tool capabilities');
  });

  it('classifies licences for the openness factor', () => {
    const open = scoreAlternative(rankingInput({ license: 'GPL-3.0-only' }));
    const sourceAvailable = scoreAlternative(
      rankingInput({ license: 'Sustainable Use', selfHostable: true }),
    );
    const freeTier = scoreAlternative(rankingInput({ license: 'Free tier', selfHostable: false }));
    const proprietary = scoreAlternative(
      rankingInput({ license: 'Proprietary', selfHostable: false }),
    );
    const unknownSelfHosted = scoreAlternative(
      rankingInput({ license: 'Custom', selfHostable: true }),
    );
    const unknownClosed = scoreAlternative(
      rankingInput({ license: 'Custom', selfHostable: false }),
    );

    expect(factor(open, 'openness').score).toBe(25);
    expect(factor(sourceAvailable, 'openness').score).toBe(14.5);
    expect(factor(freeTier, 'openness').score).toBe(3.5);
    expect(factor(proprietary, 'openness').score).toBe(1.75);
    expect(factor(unknownSelfHosted, 'openness').available).toBe(true);
    expect(factor(unknownSelfHosted, 'openness').score).toBe(25);
    expect(factor(unknownClosed, 'openness').score).toBe(0);
    expect(factor(unknownClosed, 'openness').reason).toContain('unclassified');
  });

  it('scores cost from the pricing model', () => {
    const free = scoreAlternative(rankingInput({ pricingModel: 'free' }));
    const openCore = scoreAlternative(rankingInput({ pricingModel: 'open-core' }));
    const paidSupport = scoreAlternative(rankingInput({ pricingModel: 'paid-support' }));
    const freemium = scoreAlternative(rankingInput({ pricingModel: 'freemium' }));

    expect(factor(free, 'cost').score).toBe(10);
    expect(factor(openCore, 'cost').score).toBe(8.5);
    expect(factor(paidSupport, 'cost').score).toBe(7);
    expect(factor(freemium, 'cost').score).toBe(5);
  });
});

describe('ranking config', () => {
  it('defines non-negative weights that sum to 100', () => {
    const weights = Object.values(RANKING_CONFIG.weights);

    expect(weights.every((weight) => weight >= 0)).toBe(true);
    expect(weights.reduce((sum, weight) => sum + weight, 0)).toBe(100);
  });

  it('keeps every tuning value inside its usable range', () => {
    expect(RANKING_CONFIG.activity.fullCreditWithinDays).toBeLessThan(
      RANKING_CONFIG.activity.zeroCreditAfterDays,
    );
    expect(RANKING_CONFIG.traction.starCap).toBeGreaterThan(1);
    expect(RANKING_CONFIG.openness.licenseShare + RANKING_CONFIG.openness.selfHostShare).toBe(1);
  });

  it('assigns no fabricated mid-point score to an unclassifiable licence', () => {
    expect(RANKING_CONFIG.openness.licenseScores).not.toHaveProperty('unknown');
  });
});
