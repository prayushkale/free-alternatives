import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { z } from 'zod';
import type { Catalog } from './schema.ts';
import { type LatestRelease, statsSchema, type RepositoryStats, type Stats } from './stats.ts';

export const GITHUB_API_URL = 'https://api.github.com';
export const REFRESH_USER_AGENT = 'free-alternatives-catalog-refresh';

export type GitHubTarget = {
  owner: string;
  repo: string;
  fullName: string;
};

export type RepositoryOutcome =
  | { kind: 'ok'; repository: unknown; latestRelease: unknown | null }
  | { kind: 'not-found' }
  | { kind: 'failed' }
  | { kind: 'unavailable' };

export type RepositoryFetcher = (target: GitHubTarget) => Promise<RepositoryOutcome>;

export type RefreshOptions = {
  catalog: Catalog;
  fetcher: RepositoryFetcher;
  now?: () => Date;
};

export type GitHubFetcherOptions = {
  token: string;
  fetchImpl?: typeof fetch;
  sleep?: (milliseconds: number) => Promise<void>;
  now?: () => number;
  apiUrl?: string;
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  maxRateLimitWaitMs?: number;
};

type RequestSettings = {
  token: string;
  fetchImpl: typeof fetch;
  sleep: (milliseconds: number) => Promise<void>;
  now: () => number;
  apiUrl: string;
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  maxRateLimitWaitMs: number;
};

type JsonResult = { kind: 'ok'; data: unknown } | { kind: 'not-found' } | { kind: 'failed' };

export class GitHubRateLimitError extends Error {
  readonly endpoint: string;

  constructor(endpoint: string) {
    super(`GitHub API rate limit reached for ${endpoint}; try again after the reset window.`);
    this.name = 'GitHubRateLimitError';
    this.endpoint = endpoint;
  }
}

export class GitHubAuthError extends Error {
  readonly endpoint: string;

  constructor(endpoint: string) {
    super(`GitHub rejected the workflow token or its permissions for ${endpoint}.`);
    this.name = 'GitHubAuthError';
    this.endpoint = endpoint;
  }
}

export class AllRepositoriesFailedError extends Error {
  readonly failed: number;

  constructor(failed: number) {
    super(
      `The refresh failed for all ${failed} GitHub repositories; refusing to overwrite the previous stats.`,
    );
    this.name = 'AllRepositoriesFailedError';
    this.failed = failed;
  }
}

export class MalformedResponseError extends Error {
  readonly slug: string;

  constructor(slug: string, detail: string) {
    super(`GitHub returned malformed data for "${slug}": ${detail}.`);
    this.name = 'MalformedResponseError';
    this.slug = slug;
  }
}

const repositoryPayloadSchema = z.object({
  stargazers_count: z.number().int().nonnegative(),
  pushed_at: z.iso.datetime().nullable(),
  archived: z.boolean(),
  license: z.object({ spdx_id: z.string().nullable() }).nullable(),
});

const releasePayloadSchema = z.object({
  tag_name: z.string().trim().min(1),
  published_at: z.iso.datetime().nullable(),
  created_at: z.iso.datetime().nullable(),
});

export const fixtureSetSchema = z
  .object({
    repositories: z.record(
      z.string().trim().min(1),
      z
        .object({
          repository: z.json(),
          latestRelease: z.json().nullable(),
        })
        .strict(),
    ),
  })
  .strict();

export type FixtureSet = z.infer<typeof fixtureSetSchema>;

export function parseGitHubRepo(repoUrl: string): GitHubTarget | null {
  let url: URL;

  try {
    url = new URL(repoUrl);
  } catch {
    return null;
  }

  if (url.protocol !== 'https:') {
    return null;
  }

  const host = url.hostname.toLowerCase();

  if (host !== 'github.com' && host !== 'www.github.com') {
    return null;
  }

  const [owner, repository, ...rest] = url.pathname.split('/').filter(Boolean);

  if (!owner || !repository || rest.length > 0) {
    return null;
  }

  const repo = repository.replace(/\.git$/i, '');

  if (!repo) {
    return null;
  }

  return { owner, repo, fullName: `${owner}/${repo}` };
}

export function createGitHubFetcher(options: GitHubFetcherOptions): RepositoryFetcher {
  const settings: RequestSettings = {
    token: options.token,
    fetchImpl: options.fetchImpl ?? fetch,
    sleep:
      options.sleep ??
      ((milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))),
    now: options.now ?? Date.now,
    apiUrl: (options.apiUrl ?? GITHUB_API_URL).replace(/\/+$/, ''),
    maxAttempts: options.maxAttempts ?? 4,
    baseDelayMs: options.baseDelayMs ?? 1_000,
    maxDelayMs: options.maxDelayMs ?? 30_000,
    maxRateLimitWaitMs: options.maxRateLimitWaitMs ?? 120_000,
  };

  return async (target) => {
    const repository = await requestJson(repositoryPath(target), settings);

    if (repository.kind !== 'ok') {
      return repository;
    }

    const release = await requestJson(`${repositoryPath(target)}/releases/latest`, settings);

    if (release.kind === 'failed') {
      return { kind: 'failed' };
    }

    return {
      kind: 'ok',
      repository: repository.data,
      latestRelease: release.kind === 'ok' ? release.data : null,
    };
  };
}

export function createFixtureFetcher(fixtures: FixtureSet): RepositoryFetcher {
  const byName = new Map(
    Object.entries(fixtures.repositories).map(([name, fixture]) => [name.toLowerCase(), fixture]),
  );

  return async (target) => {
    const fixture = byName.get(target.fullName.toLowerCase());

    if (!fixture) {
      return { kind: 'unavailable' };
    }

    return { kind: 'ok', repository: fixture.repository, latestRelease: fixture.latestRelease };
  };
}

export async function refreshStats(options: RefreshOptions): Promise<Stats> {
  const repositories: Record<string, RepositoryStats> = {};
  const now = options.now ?? (() => new Date());

  for (const alternative of options.catalog.alternatives) {
    const repoUrl = alternative.repo;

    if (!repoUrl) {
      continue;
    }

    const target = parseGitHubRepo(repoUrl);
    repositories[alternative.slug] = target
      ? toRepositoryStats(alternative.slug, repoUrl, await options.fetcher(target))
      : { status: 'skipped', repo: repoUrl, reason: 'not-github' };
  }

  const entries = Object.values(repositories);
  const failed = entries.filter((entry) => entry.status === 'error').length;

  if (failed > 0 && !entries.some((entry) => entry.status === 'ok')) {
    throw new AllRepositoriesFailedError(failed);
  }

  return statsSchema.parse({
    schemaVersion: 1,
    fetchedAt: now().toISOString(),
    repositories,
  });
}

export function readStatsFile(path: string): Stats | null {
  try {
    return statsSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
  } catch {
    return null;
  }
}

export function statsChanged(previous: Stats | null, next: Stats): boolean {
  if (!previous) {
    return true;
  }

  return canonicalRepositories(previous) !== canonicalRepositories(next);
}

export function serializeStats(stats: Stats): string {
  const sorted = { ...stats, repositories: sortRecord(stats.repositories) };
  return `${JSON.stringify(sorted, null, 2)}\n`;
}

export function writeStatsFile(path: string, stats: Stats): void {
  const temporary = `${path}.${process.pid}.tmp`;

  try {
    writeFileSync(temporary, serializeStats(stats), 'utf8');
    renameSync(temporary, path);
  } finally {
    rmSync(temporary, { force: true });
  }
}

export function writeStatsIfChanged(path: string, next: Stats): { changed: boolean; stats: Stats } {
  const previous = readStatsFile(path);

  if (previous && !statsChanged(previous, next)) {
    return { changed: false, stats: previous };
  }

  writeStatsFile(path, next);
  return { changed: true, stats: next };
}

function repositoryPath(target: GitHubTarget): string {
  return `/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}`;
}

async function requestJson(path: string, settings: RequestSettings): Promise<JsonResult> {
  const url = `${settings.apiUrl}${path}`;

  for (let attempt = 0; attempt < settings.maxAttempts; attempt += 1) {
    let response: Response;

    try {
      response = await settings.fetchImpl(url, {
        headers: {
          accept: 'application/vnd.github+json',
          authorization: `Bearer ${settings.token}`,
          'user-agent': REFRESH_USER_AGENT,
          'x-github-api-version': '2022-11-28',
        },
      });
    } catch {
      if (attempt === settings.maxAttempts - 1) {
        return { kind: 'failed' };
      }

      await settings.sleep(backoff(attempt, settings));
      continue;
    }

    if (response.status === 200) {
      try {
        return { kind: 'ok', data: await response.json() };
      } catch {
        return { kind: 'failed' };
      }
    }

    if (response.status === 404) {
      return { kind: 'not-found' };
    }

    if (response.status === 401) {
      throw new GitHubAuthError(path);
    }

    if (isRateLimited(response)) {
      const delay = rateLimitDelay(response, attempt, settings);

      if (delay === null || attempt === settings.maxAttempts - 1) {
        throw new GitHubRateLimitError(path);
      }

      await settings.sleep(delay);
      continue;
    }

    if (response.status === 403) {
      throw new GitHubAuthError(path);
    }

    if (response.status >= 500 && attempt < settings.maxAttempts - 1) {
      await settings.sleep(backoff(attempt, settings));
      continue;
    }

    return { kind: 'failed' };
  }

  return { kind: 'failed' };
}

function isRateLimited(response: Response): boolean {
  if (response.status === 429) {
    return true;
  }

  if (response.status !== 403) {
    return false;
  }

  return (
    response.headers.get('x-ratelimit-remaining') === '0' || response.headers.has('retry-after')
  );
}

function rateLimitDelay(
  response: Response,
  attempt: number,
  settings: RequestSettings,
): number | null {
  const retryAfter = Number(response.headers.get('retry-after'));

  if (response.headers.has('retry-after') && Number.isFinite(retryAfter) && retryAfter >= 0) {
    return Math.min(retryAfter * 1_000, settings.maxDelayMs);
  }

  const reset = Number(response.headers.get('x-ratelimit-reset'));

  if (Number.isFinite(reset) && reset > 0) {
    const wait = reset * 1_000 - settings.now();

    if (wait > settings.maxRateLimitWaitMs) {
      return null;
    }

    return Math.min(Math.max(wait, 0) + 1_000, settings.maxDelayMs);
  }

  return backoff(attempt, settings);
}

function backoff(attempt: number, settings: RequestSettings): number {
  return Math.min(settings.baseDelayMs * 2 ** attempt, settings.maxDelayMs);
}

function toRepositoryStats(
  slug: string,
  repoUrl: string,
  outcome: RepositoryOutcome,
): RepositoryStats {
  switch (outcome.kind) {
    case 'unavailable':
      return { status: 'skipped', repo: repoUrl, reason: 'offline-fixture-missing' };
    case 'not-found':
      return { status: 'error', repo: repoUrl, reason: 'not-found' };
    case 'failed':
      return { status: 'error', repo: repoUrl, reason: 'request-failed' };
    case 'ok': {
      const repository = repositoryPayloadSchema.safeParse(outcome.repository);

      if (!repository.success) {
        throw new MalformedResponseError(slug, 'repository payload');
      }

      let latestRelease: LatestRelease | null = null;

      if (outcome.latestRelease !== null) {
        const release = releasePayloadSchema.safeParse(outcome.latestRelease);

        if (!release.success) {
          throw new MalformedResponseError(slug, 'latest release payload');
        }

        const publishedAt = release.data.published_at ?? release.data.created_at;

        if (publishedAt === null) {
          throw new MalformedResponseError(slug, 'latest release date');
        }

        latestRelease = { tag: release.data.tag_name, publishedAt };
      }

      const spdx = repository.data.license?.spdx_id ?? null;

      return {
        status: 'ok',
        repo: repoUrl,
        stars: repository.data.stargazers_count,
        license: spdx && spdx !== 'NOASSERTION' ? spdx : null,
        pushedAt: repository.data.pushed_at,
        archived: repository.data.archived,
        latestRelease,
      };
    }
  }
}

function canonicalRepositories(stats: Stats): string {
  return JSON.stringify(sortRecord(stats.repositories));
}

function sortRecord<T>(record: Record<string, T>): Record<string, T> {
  return Object.fromEntries(
    Object.entries(record).sort(([left], [right]) => left.localeCompare(right, 'en')),
  );
}
