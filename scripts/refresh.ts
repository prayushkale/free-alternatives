import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import {
  createFixtureFetcher,
  createGitHubFetcher,
  fixtureSetSchema,
  refreshStats,
  writeStatsIfChanged,
} from '../src/lib/refresh.ts';
import { catalogSchema } from '../src/lib/schema.ts';
import type { Stats } from '../src/lib/stats.ts';

const DEFAULT_CATALOG = 'data/alternatives.json';
const DEFAULT_STATS = 'data/stats.json';
const DEFAULT_FIXTURES = 'fixtures/refresh/github.json';

async function main() {
  const { values } = parseArgs({
    options: {
      offline: { type: 'boolean', default: false },
      catalog: { type: 'string', default: DEFAULT_CATALOG },
      out: { type: 'string', default: DEFAULT_STATS },
      fixtures: { type: 'string', default: DEFAULT_FIXTURES },
    },
  });

  const catalog = catalogSchema.parse(JSON.parse(readFileSync(values.catalog, 'utf8')));
  const fetcher = values.offline
    ? createFixtureFetcher(
        fixtureSetSchema.parse(JSON.parse(readFileSync(values.fixtures, 'utf8'))),
      )
    : createGitHubFetcher({ token: requireToken() });

  const stats = await refreshStats({ catalog, fetcher });
  const result = writeStatsIfChanged(values.out, stats);

  if (!result.changed) {
    console.log(`No metadata changes; ${values.out} left untouched.`);
  } else {
    const summary = summarize(result.stats);
    console.log(
      `Updated ${values.out}: ${summary.ok} ok, ${summary.error} errors, ${summary.skipped} skipped.`,
    );
  }

  reportErrors(result.stats);
}

function requireToken(): string {
  const token = process.env.GITHUB_TOKEN?.trim();

  if (!token) {
    throw new Error('GITHUB_TOKEN is not set. Run with --offline to use committed fixtures.');
  }

  return token;
}

function summarize(stats: Stats) {
  const summary = { ok: 0, error: 0, skipped: 0 };

  for (const entry of Object.values(stats.repositories)) {
    if (entry.status === 'ok') {
      summary.ok += 1;
    } else if (entry.status === 'error') {
      summary.error += 1;
    } else {
      summary.skipped += 1;
    }
  }

  return summary;
}

function reportErrors(stats: Stats) {
  const slugs = Object.entries(stats.repositories)
    .filter(([, entry]) => entry.status === 'error')
    .map(([slug]) => slug);

  if (slugs.length > 0) {
    console.warn(`Repositories that could not be read: ${slugs.join(', ')}`);
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Refresh failed: ${message}`);
  console.error('No generated file was written; the previous catalog data is unchanged.');
  process.exitCode = 1;
});
