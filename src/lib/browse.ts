import type { RankingResult } from './ranking';
import { licenseGroupFor } from './ranking';
import type { LicenseGroup, RankingFactor } from './ranking.config';
import { PLATFORMS, PRICING_MODELS, type Platform, type PricingModel } from './schema';

export const SORT_KEYS = ['overall', 'activity', 'popularity', 'license'] as const;

export type SortKey = (typeof SORT_KEYS)[number];

export const LICENSE_GROUPS = [
  'open',
  'source-available',
  'free-tier',
  'proprietary',
  'unknown',
] as const;

export type BrowseState = {
  sort: SortKey;
  platforms: Platform[];
  license: LicenseGroup | null;
  selfHostable: boolean | null;
  pricing: PricingModel[];
};

export const DEFAULT_BROWSE_STATE: BrowseState = {
  sort: 'overall',
  platforms: [],
  license: null,
  selfHostable: null,
  pricing: [],
};

export const BROWSE_PARAMS = {
  sort: 'sort',
  platform: 'platform',
  license: 'license',
  selfHostable: 'self-hosted',
  pricing: 'pricing',
} as const;

export type BrowsableAlternative = {
  entry: {
    slug: string;
    name: string;
    license: string;
    platforms: readonly Platform[];
    selfHostable: boolean;
    pricingModel: PricingModel;
  };
  ranking: RankingResult;
};

export function parseBrowseState(search: string): BrowseState {
  const params = new URLSearchParams(search);
  const sort = params.get(BROWSE_PARAMS.sort);
  const license = params.get(BROWSE_PARAMS.license);
  const selfHosted = params.get(BROWSE_PARAMS.selfHostable);

  return {
    sort: SORT_KEYS.includes(sort as SortKey) ? (sort as SortKey) : DEFAULT_BROWSE_STATE.sort,
    platforms: parseList(params.get(BROWSE_PARAMS.platform), PLATFORMS),
    license: LICENSE_GROUPS.includes(license as LicenseGroup)
      ? (license as LicenseGroup)
      : DEFAULT_BROWSE_STATE.license,
    selfHostable: selfHosted === 'yes' ? true : selfHosted === 'no' ? false : null,
    pricing: parseList(params.get(BROWSE_PARAMS.pricing), PRICING_MODELS),
  };
}

export function applyBrowseState<T extends BrowsableAlternative>(
  alternatives: readonly T[],
  state: BrowseState,
): T[] {
  return alternatives
    .filter((alternative) => matchesFilters(alternative, state))
    .sort(comparatorFor(state.sort));
}

export function browseUrl(current: string, state: BrowseState): string {
  const url = new URL(current);

  setOrDelete(url.searchParams, BROWSE_PARAMS.sort, state.sort === 'overall' ? null : state.sort);
  setOrDelete(url.searchParams, BROWSE_PARAMS.platform, state.platforms.join(',') || null);
  setOrDelete(url.searchParams, BROWSE_PARAMS.license, state.license);
  setOrDelete(
    url.searchParams,
    BROWSE_PARAMS.selfHostable,
    state.selfHostable === null ? null : state.selfHostable ? 'yes' : 'no',
  );
  setOrDelete(url.searchParams, BROWSE_PARAMS.pricing, state.pricing.join(',') || null);

  url.search = url.search.replaceAll('%2C', ',');

  return url.toString();
}

export function activeFilterCount(state: BrowseState): number {
  return [
    state.platforms.length > 0,
    state.license !== null,
    state.selfHostable !== null,
    state.pricing.length > 0,
  ].filter(Boolean).length;
}

function parseList<T extends string>(value: string | null, allowed: readonly T[]): T[] {
  if (!value) {
    return [];
  }

  const selected = new Set(value.split(',').map((item) => item.trim()));

  return allowed.filter((item) => selected.has(item));
}

function setOrDelete(params: URLSearchParams, key: string, value: string | null): void {
  if (value === null || value === '') {
    params.delete(key);
  } else {
    params.set(key, value);
  }
}

function matchesFilters(alternative: BrowsableAlternative, state: BrowseState): boolean {
  const { entry } = alternative;

  if (
    state.platforms.length > 0 &&
    !state.platforms.some((platform) => entry.platforms.includes(platform))
  ) {
    return false;
  }

  if (state.license !== null && licenseGroupFor(entry.license) !== state.license) {
    return false;
  }

  if (state.selfHostable !== null && entry.selfHostable !== state.selfHostable) {
    return false;
  }

  if (state.pricing.length > 0 && !state.pricing.includes(entry.pricingModel)) {
    return false;
  }

  return true;
}

const LICENSE_GROUP_RANK: Record<LicenseGroup, number> = {
  open: 0,
  'source-available': 1,
  'free-tier': 2,
  proprietary: 3,
  unknown: 4,
};

function comparatorFor(
  sort: SortKey,
): (left: BrowsableAlternative, right: BrowsableAlternative) => number {
  return (left, right) => {
    if (sort === 'license') {
      const byGroup = licenseRank(left.entry.license) - licenseRank(right.entry.license);

      if (byGroup !== 0) {
        return byGroup;
      }

      const byLicense = left.entry.license.localeCompare(right.entry.license, 'en', {
        sensitivity: 'base',
      });

      if (byLicense !== 0) {
        return byLicense;
      }
    } else {
      const difference = sortValue(right, sort) - sortValue(left, sort);

      if (difference !== 0) {
        return difference;
      }
    }

    if (left.ranking.score !== right.ranking.score) {
      return right.ranking.score - left.ranking.score;
    }

    return (
      left.entry.name.localeCompare(right.entry.name, 'en', { sensitivity: 'base' }) ||
      left.entry.slug.localeCompare(right.entry.slug, 'en')
    );
  };
}

function licenseRank(license: string): number {
  return LICENSE_GROUP_RANK[licenseGroupFor(license)];
}

function sortValue(alternative: BrowsableAlternative, sort: SortKey): number {
  if (sort === 'overall') {
    return alternative.ranking.score;
  }

  return factorRatio(alternative.ranking, sort === 'activity' ? 'activity' : 'traction');
}

function factorRatio(ranking: RankingResult, factor: RankingFactor): number {
  const measured = ranking.breakdown.find((item) => item.factor === factor);

  return measured?.available ? measured.ratio : -1;
}
