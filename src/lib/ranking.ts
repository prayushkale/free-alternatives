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
  tags?: readonly string[];
  replacedTags?: readonly string[];
  repo?: RepositoryStats;
  asOf: string;
};

export type FactorBreakdown = {
  factor: RankingFactor;
  weight: number;
  ratio: number;
  score: number;
  reason: string;
};

export type RankingResult = {
  slug: string;
  name: string;
  score: number;
  breakdown: FactorBreakdown[];
};

type FactorScore = {
  ratio: number;
  reason: string;
};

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

  const breakdown = RANKING_FACTORS.map((factor) => {
    const weight = config.weights[factor];
    const ratio = clamp01(factors[factor].ratio);

    return {
      factor,
      weight,
      ratio: round(ratio, 4),
      score: round(ratio * weight, 2),
      reason: factors[factor].reason,
    };
  });

  const score = round(
    breakdown.reduce((total, factor) => total + factor.score, 0),
    2,
  );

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
  const group = classifyLicense(input.license, config);
  const licenseScore = config.openness.licenseScores[group];
  const ratio =
    licenseScore * config.openness.licenseShare +
    (input.selfHostable ? config.openness.selfHostShare : 0);

  return {
    ratio,
    reason: `${input.license} licence (${group}); ${
      input.selfHostable ? 'self-hostable' : 'not self-hostable'
    }`,
  };
}

function scoreActivity(input: RankingInput, config: RankingConfig): FactorScore {
  if (input.repo?.status !== 'ok') {
    return {
      ratio: config.missingFactorRatio,
      reason: 'No repository metadata; neutral activity score',
    };
  }

  const latest = latestActivityTime(input.repo);
  const asOf = toTime(input.asOf);

  if (latest === null || asOf === null) {
    return {
      ratio: config.missingFactorRatio,
      reason: 'No comparable activity date; neutral activity score',
    };
  }

  const days = Math.max(0, (asOf - latest) / MILLISECONDS_PER_DAY);
  const { fullCreditWithinDays, zeroCreditAfterDays, archivedRatio } = config.activity;
  const fresh = recencyRatio(days, fullCreditWithinDays, zeroCreditAfterDays);
  const ratio = input.repo.archived ? Math.min(fresh, archivedRatio) : fresh;
  const daysLabel = Math.round(days);

  return {
    ratio,
    reason: input.repo.archived
      ? `Repository archived; last activity ${daysLabel} day(s) before ${input.asOf}`
      : `Last activity ${daysLabel} day(s) before ${input.asOf}`,
  };
}

function scoreTraction(input: RankingInput, config: RankingConfig): FactorScore {
  if (input.repo?.status !== 'ok') {
    return {
      ratio: config.missingFactorRatio,
      reason: 'No repository metadata; neutral traction score',
    };
  }

  const { stars, archived } = input.repo;
  const starCap = Math.max(config.traction.starCap, 1);
  const scaled = Math.log10(1 + Math.max(stars, 0)) / Math.log10(1 + starCap);
  const ratio = clamp01(scaled) * (archived ? config.traction.archivedMultiplier : 1);

  return {
    ratio,
    reason: `${stars} GitHub stars${archived ? '; archived' : ''}`,
  };
}

function scoreCoverage(input: RankingInput, config: RankingConfig): FactorScore {
  const required = uniqueTags(input.replacedTags ?? []);

  if (required.length === 0) {
    return {
      ratio: config.missingFactorRatio,
      reason: 'No curated paid-tool tags; neutral coverage score',
    };
  }

  if (input.tags === undefined) {
    return {
      ratio: config.missingFactorRatio,
      reason: 'No curated alternative tags; neutral coverage score',
    };
  }

  const owned = new Set(uniqueTags(input.tags));
  const covered = required.filter((tag) => owned.has(tag));

  return {
    ratio: covered.length / required.length,
    reason: `${covered.length} of ${required.length} curated capability tags covered`,
  };
}

function scoreCost(input: RankingInput, config: RankingConfig): FactorScore {
  return {
    ratio: config.cost.pricingModelScores[input.pricingModel],
    reason: `${input.pricingModel} pricing model`,
  };
}

function classifyLicense(license: string, config: RankingConfig): LicenseGroup {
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
