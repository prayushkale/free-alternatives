import type { CompareTool } from './compare';
import type { RankedAlternative } from './detail';
import { formatDate, formatScore } from './format';
import type { RepositoryStats } from './stats';

function activityTime(repo: RepositoryStats | undefined): number | undefined {
  if (repo?.status !== 'ok') {
    return undefined;
  }

  const value = repo.latestRelease?.publishedAt ?? repo.pushedAt;

  if (!value) {
    return undefined;
  }

  const parsed = Date.parse(value);

  return Number.isFinite(parsed) ? parsed : undefined;
}

export function toCompareTool(item: RankedAlternative): CompareTool {
  const repo = item.repo?.status === 'ok' ? item.repo : undefined;

  return {
    slug: item.entry.slug,
    name: item.entry.name,
    website: item.entry.website,
    license: item.entry.license,
    platforms: item.entry.platforms,
    selfHostable: item.entry.selfHostable,
    pricingModel: item.entry.pricingModel,
    language: item.entry.language,
    lastVerified: formatDate(item.entry.verifiedAt),
    score: item.ranking.score,
    scoreLabel: formatScore(item.ranking.score),
    activity: repo ? item.activity : undefined,
    activityTime: activityTime(repo),
    stars: repo?.stars,
    starsLabel: item.stars,
  };
}
