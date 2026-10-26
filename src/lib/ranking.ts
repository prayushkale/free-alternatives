import {
  RANKING_CONFIG,
  RANKING_FACTORS,
  type LicenseGroup,
  type RankingConfig,
  type RankingFactor,
} from './ranking.config';
import type { PricingModel } from './schema';
import type { RepositoryStats } from './stats';

const MILLISECONDS_PER_DAY = 86_400_000;

export type RankingInput = {
  slug: string;
  name: string;
  license: string;
  selfHostable: boolean;
  pricingModel: PricingModel;
  /**
   * Capability tags declared by the paid tools this alternative replaces.
   * Present for every committed catalog entry; optional so the engine still
   * handles partially tagged input.
   */
  capabilities?: readonly string[];
  /**
   * Curated capability tags the alternative covers. Present for every committed
   * catalog entry; undefined means the tags are missing and coverage is
   * unavailable.
   */
  covers?: readonly string[];
  repo?: RepositoryStats;
  asOf: string;
};

export type FactorBreakdown = {
  factor: RankingFactor;
  /** False when the input lacks the data this factor needs. */
  available: boolean;
  /** Effective weight after unavailable factors are excluded and the rest renormalise. */
  weight: number;
  ratio: number;
  /** Earned points. The reported total is the exact sum of these. */
  score: number;
  reason: string;
};

export type RankingResult = {
  slug: string;
  name: string;
  score: number;
  breakdown: FactorBreakdown[];
};

type FactorScore =
  { available: true; ratio: number; reason: string } | { available: false; reason: string };

type OkRepositoryStats = Extract<RepositoryStats, { status: 'ok' }>;

export function scoreAlternative(
  input: RankingInput,
  config: RankingConfig = RANKING_CONFIG,
): RankingResult {
  const factors: Record<RankingFactor, FactorScore> = {
    openness: scoreOpenness(input, config),
    activity: scoreActivity(input, config),
    traction: scoreTraction(input, config),
    coverage: scoreCoverage(input, config),
    cost: scoreCost(input, config),
  };

  const availableWeight = RANKING_FACTORS.reduce(
    (total, factor) => total + (factors[factor].available ? config.weights[factor] : 0),
    0,
  );

  const breakdown = RANKING_FACTORS.map((factor) => {
    const measured = factors[factor];

    if (!measured.available) {
      return {
        factor,
        available: false,
        weight: 0,
        ratio: 0,
        score: 0,
        reason: measured.reason,
      };
    }

    const weight =
      availableWeight > 0 ? round((config.weights[factor] / availableWeight) * 100, 4) : 0;
    const ratio = round(clamp01(measured.ratio), 4);

    return {
      factor,
      available: true,
      weight,
      ratio,
      score: round(ratio * weight, 2),
      reason: measured.reason,
    };
  });

  const score = breakdown.reduce((total, factor) => total + factor.score, 0);

  return { slug: input.slug, name: input.name, score, breakdown };
}

export function rankAlternatives(
  inputs: readonly RankingInput[],
  config: RankingConfig = RANKING_CONFIG,
): RankingResult[] {
  return inputs.map((input) => scoreAlternative(input, config)).sort(compareByScoreThenName);
}

function compareByScoreThenName(left: RankingResult, right: RankingResult): number {
  if (left.score !== right.score) {
    return right.score - left.score;
  }

  return (
    left.name.localeCompare(right.name, 'en', { sensitivity: 'base' }) ||
    left.slug.localeCompare(right.slug, 'en')
  );
}

function scoreOpenness(input: RankingInput, config: RankingConfig): FactorScore {
  const group = licenseGroupFor(input.license, config);

  if (group === 'unknown') {
    return {
      available: true,
      ratio: input.selfHostable ? 1 : 0,
      reason: `${input.license} licence is unclassified; scored on self-hostability only (not enough data for the licence share)`,
    };
  }

  const licenseScore = config.openness.licenseScores[group];
  const ratio =
    licenseScore * config.openness.licenseShare +
    (input.selfHostable ? config.openness.selfHostShare : 0);

  return {
    available: true,
    ratio,
    reason: `${input.license} licence (${group}); ${
      input.selfHostable ? 'self-hostable' : 'not self-hostable'
    }`,
  };
}

function scoreActivity(input: RankingInput, config: RankingConfig): FactorScore {
  if (input.repo?.status !== 'ok') {
    return {
      available: false,
      reason: 'No repository metadata; activity unavailable (not enough data)',
    };
  }

  const latest = latestActivityTime(input.repo);
  const asOf = toTime(input.asOf);

  if (latest === null || asOf === null) {
    return {
      available: false,
      reason: 'No comparable repository activity date; activity unavailable (not enough data)',
    };
  }

  const days = Math.max(0, (asOf - latest) / MILLISECONDS_PER_DAY);
  const { fullCreditWithinDays, zeroCreditAfterDays, archivedRatio } = config.activity;
  const fresh = recencyRatio(days, fullCreditWithinDays, zeroCreditAfterDays);
  const ratio = input.repo.archived ? Math.min(fresh, archivedRatio) : fresh;
  const daysLabel = Math.round(days);

  return {
    available: true,
    ratio,
    reason: input.repo.archived
      ? `Repository archived; last activity ${daysLabel} day(s) before ${input.asOf}`
      : `Last activity ${daysLabel} day(s) before ${input.asOf}`,
  };
}

function scoreTraction(input: RankingInput, config: RankingConfig): FactorScore {
  if (input.repo?.status !== 'ok') {
    return {
      available: false,
      reason: 'No repository metadata; traction unavailable (not enough data)',
    };
  }

  const { stars, archived } = input.repo;
  const starCap = Math.max(config.traction.starCap, 1);
  const scaled = Math.log10(1 + Math.max(stars, 0)) / Math.log10(1 + starCap);
  const ratio = clamp01(scaled) * (archived ? config.traction.archivedMultiplier : 1);

  return {
    available: true,
    ratio,
    reason: `${stars} GitHub stars${archived ? '; archived' : ''}`,
  };
}

function scoreCoverage(input: RankingInput, config: RankingConfig): FactorScore {
  const required = uniqueTags(input.capabilities ?? []);

  if (required.length === 0) {
    return {
      available: false,
      reason: 'No curated paid-tool capabilities; coverage unavailable (not enough data)',
    };
  }

  if (input.covers === undefined) {
    return {
      available: false,
      reason: 'No curated alternative capabilities; coverage unavailable (not enough data)',
    };
  }

  const owned = new Set(uniqueTags(input.covers));
  const covered = required.filter((tag) => owned.has(tag));

  return {
    available: true,
    ratio: covered.length / required.length,
    reason: `${covered.length} of ${required.length} curated capability tags covered`,
  };
}

function scoreCost(input: RankingInput, config: RankingConfig): FactorScore {
  return {
    available: true,
    ratio: config.cost.pricingModelScores[input.pricingModel],
    reason: `${input.pricingModel} pricing model`,
  };
}

export function licenseGroupFor(
  license: string,
  config: RankingConfig = RANKING_CONFIG,
): LicenseGroup {
  const normalized = normalizeLicense(license);

  for (const group of ['open', 'source-available', 'free-tier', 'proprietary'] as const) {
    if (config.openness.licenseGroups[group].includes(normalized)) {
      return group;
    }
  }

  return 'unknown';
}

function normalizeLicense(license: string): string {
  return license
    .trim()
    .toLowerCase()
    .replace(/\+$/, '')
    .replace(/-(?:only|or-later)$/, '')
    .replace(/\s+/g, ' ');
}

function uniqueTags(tags: readonly string[]): string[] {
  return [...new Set(tags.map((tag) => tag.trim().toLowerCase()).filter((tag) => tag.length > 0))];
}

function latestActivityTime(repo: OkRepositoryStats): number | null {
  const times = [toTime(repo.pushedAt), toTime(repo.latestRelease?.publishedAt ?? null)].filter(
    (time): time is number => time !== null,
  );

  return times.length > 0 ? Math.max(...times) : null;
}

function toTime(value: string | null): number | null {
  if (!value) {
    return null;
  }

  const parsed = Date.parse(value.length === 10 ? `${value}T00:00:00Z` : value);

  return Number.isFinite(parsed) ? parsed : null;
}

function recencyRatio(
  days: number,
  fullCreditWithinDays: number,
  zeroCreditAfterDays: number,
): number {
  if (days <= fullCreditWithinDays) {
    return 1;
  }

  if (zeroCreditAfterDays <= fullCreditWithinDays || days >= zeroCreditAfterDays) {
    return 0;
  }

  return (zeroCreditAfterDays - days) / (zeroCreditAfterDays - fullCreditWithinDays);
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.min(1, Math.max(0, value));
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;

  return Math.round(value * factor) / factor;
}
