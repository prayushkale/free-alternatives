import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { statsSchema, type RepositoryStats, type Stats } from './stats';

const statsPath = join(process.cwd(), 'data', 'stats.json');

export function loadRepositoryStats(): Stats | undefined {
  if (!existsSync(statsPath)) {
    return undefined;
  }

  return statsSchema.parse(JSON.parse(readFileSync(statsPath, 'utf8')));
}

export const repositoryStats = loadRepositoryStats();

export function findRepositoryStats(
  slug: string,
  stats: Stats | undefined = repositoryStats,
): RepositoryStats | undefined {
  return stats?.repositories[slug];
}
