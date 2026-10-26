import { alternativeEntries, catalog, type CatalogEntry } from './catalog';
import { rankAlternatives, type RankingInput, type RankingResult } from './ranking';
import { findRepositoryStats } from './repository-stats';
import type { RepositoryStats, Stats } from './stats';

const dateFormatter = new Intl.DateTimeFormat('en', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

const scoreFormatter = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
const countFormatter = new Intl.NumberFormat('en');

export type AlternativeSummary = {
  repo?: RepositoryStats;
  activity: string;
  stars?: string;
  issueUrl?: string;
};

export type RankedAlternative = AlternativeSummary & {
  entry: CatalogEntry;
  ranking: RankingResult;
};

export function formatDate(isoDate: string): string {
  const value = isoDate.length === 10 ? `${isoDate}T00:00:00Z` : isoDate;

  return dateFormatter.format(new Date(value));
}

export function formatScore(score: number): string {
  return scoreFormatter.format(score);
}

export function activityLabel(repo: RepositoryStats | undefined): string {
  if (!repo || repo.status !== 'ok') {
    return 'Not available';
  }

  const suffix = repo.archived ? ' (archived)' : '';

  if (repo.latestRelease) {
    return `Last release ${formatDate(repo.latestRelease.publishedAt)}${suffix}`;
  }

  if (repo.pushedAt) {
    return `Last commit ${formatDate(repo.pushedAt)}${suffix}`;
  }

  return `No release or commit recorded${suffix}`;
}

export function starsLabel(repo: RepositoryStats | undefined): string | undefined {
  return repo?.status === 'ok' ? countFormatter.format(repo.stars) : undefined;
}

export function reportIssueUrl(repoUrl: string | undefined): string | undefined {
  if (!repoUrl) {
    return undefined;
  }

  const url = new URL(repoUrl);
  const segments = url.pathname.split('/').filter(Boolean);

  if (segments.length !== 2) {
    return undefined;
  }

  const base = `${url.origin}/${segments[0]}/${segments[1]}`;

  if (url.hostname === 'github.com' || url.hostname === 'projects.blender.org') {
    return `${base}/issues/new`;
  }

  if (
    url.hostname === 'gitlab.com' ||
    url.hostname === 'gitlab.gnome.org' ||
    url.hostname === 'invent.kde.org'
  ) {
    return `${base}/-/issues/new`;
  }

  return undefined;
}

export function summarizeAlternative(entry: CatalogEntry, stats?: Stats): AlternativeSummary {
  const repo = findRepositoryStats(entry.slug, stats);

  return {
    repo,
    activity: activityLabel(repo),
    stars: starsLabel(repo),
    issueUrl: reportIssueUrl(entry.repo),
  };
}

export function rankingInputFor(entry: CatalogEntry, stats?: Stats): RankingInput {
  return {
    slug: entry.slug,
    name: entry.name,
    license: entry.license,
    selfHostable: entry.selfHostable,
    pricingModel: entry.pricingModel,
    capabilities: entry.replacedTools.flatMap((tool) => tool.capabilities ?? []),
    covers: entry.covers,
    repo: findRepositoryStats(entry.slug, stats),
    asOf: catalog.updatedAt,
  };
}

export function rankedAlternativesFor(paidToolSlug: string, stats?: Stats): RankedAlternative[] {
  const candidates = alternativeEntries.filter((entry) => entry.replaces.includes(paidToolSlug));
  const bySlug = new Map(candidates.map((entry) => [entry.slug, entry]));
  const ranked = rankAlternatives(candidates.map((entry) => rankingInputFor(entry, stats)));

  return ranked.map((ranking) => {
    const entry = bySlug.get(ranking.slug);

    if (!entry) {
      throw new Error(`Ranked alternative "${ranking.slug}" is missing from the catalog view`);
    }

    return { entry, ranking, ...summarizeAlternative(entry, stats) };
  });
}
