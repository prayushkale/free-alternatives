import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it, vi } from 'vitest';
import {
  createFixtureFetcher,
  createGitHubFetcher,
  fixtureSetSchema,
  GitHubAuthError,
  GitHubRateLimitError,
  MalformedResponseError,
  parseGitHubRepo,
  readStatsFile,
  refreshStats,
  REFRESH_USER_AGENT,
  serializeStats,
  statsChanged,
  writeStatsFile,
  writeStatsIfChanged,
  type RepositoryFetcher,
  type RepositoryOutcome,
} from '../src/lib/refresh.ts';
import { catalogSchema, type Alternative, type Catalog } from '../src/lib/schema.ts';
import { statsSchema, type Stats } from '../src/lib/stats.ts';

const fixedNow = () => new Date('2026-10-26T06:00:00Z');

const repositoryPayload = {
  stargazers_count: 321,
  pushed_at: '2026-10-25T18:42:00Z',
  archived: false,
  license: { spdx_id: 'MIT' },
  name: 'ignored by the refresh',
};

const releasePayload = {
  tag_name: 'v1.2.3',
  published_at: '2026-09-01T00:00:00Z',
  created_at: '2026-09-01T00:00:00Z',
};

function makeAlternative(overrides: Partial<Alternative> & { slug: string }): Alternative {
  return {
    name: `Tool ${overrides.slug}`,
    website: `https://example.com/${overrides.slug}`,
    license: 'MIT',
    platforms: ['linux'],
    selfHostable: false,
    pricingModel: 'free',
    language: 'TypeScript',
    description: 'A free tool used to exercise the refresh pipeline.',
    sourceUrl: 'https://example.com/source',
    verifiedAt: '2026-10-24',
    replaces: ['adobe-photoshop'],
    featured: false,
    ...overrides,
  };
}

function makeCatalog(alternatives: Alternative[]): Catalog {
  return catalogSchema.parse({
    schemaVersion: 3,
    updatedAt: '2026-10-26',
    paidTools: [
      {
        slug: 'adobe-photoshop',
        name: 'Adobe Photoshop',
        aliases: ['Photoshop'],
        category: 'design',
        vendor: 'Adobe',
        pricing: { amount: '$22.99/mo', currency: 'USD' },
        description: 'Raster image editor for photo retouching and compositing.',
      },
    ],
    alternatives,
  });
}

function fixedFetcher(outcomes: Record<string, RepositoryOutcome>): RepositoryFetcher {
  return async (target) => outcomes[target.fullName] ?? { kind: 'unavailable' };
}

function jsonResponse(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {},
): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { 'content-type': 'application/json', ...init.headers },
  });
}

function sampleStats(options: { stars?: number; fetchedAt?: string } = {}): Stats {
  return {
    schemaVersion: 1,
    fetchedAt: options.fetchedAt ?? '2026-10-26T06:00:00.000Z',
    repositories: {
      zeta: {
        status: 'ok',
        repo: 'https://github.com/acme/zeta',
        stars: options.stars ?? 10,
        license: 'MIT',
        pushedAt: '2026-10-25T18:42:00Z',
        archived: false,
        latestRelease: null,
      },
      alpha: {
        status: 'skipped',
        repo: 'https://gitlab.com/acme/alpha',
        reason: 'not-github',
      },
    },
  };
}

describe('parseGitHubRepo', () => {
  it('accepts a github.com repository URL', () => {
    expect(parseGitHubRepo('https://github.com/penpot/penpot')).toEqual({
      owner: 'penpot',
      repo: 'penpot',
      fullName: 'penpot/penpot',
    });
  });

  it('accepts www, a trailing slash, and a .git suffix', () => {
    expect(parseGitHubRepo('https://www.github.com/acme/tool.git/')).toEqual({
      owner: 'acme',
      repo: 'tool',
      fullName: 'acme/tool',
    });
  });

  it('rejects repositories hosted outside GitHub', () => {
    for (const url of [
      'https://gitlab.com/inkscape/inkscape',
      'https://invent.kde.org/graphics/krita',
      'https://git.libreoffice.org/core',
      'https://projects.blender.org/blender/blender',
    ]) {
      expect(parseGitHubRepo(url), url).toBeNull();
    }
  });

  it('rejects non-https URLs, deep paths, and malformed URLs', () => {
    for (const url of [
      'http://github.com/acme/tool',
      'https://github.com/acme/tool/tree/main',
      'https://github.com/acme',
      'not a url',
    ]) {
      expect(parseGitHubRepo(url), url).toBeNull();
    }
  });
});

describe('refreshStats', () => {
  it('maps repository metadata and keeps the catalog order', async () => {
    const catalog = makeCatalog([
      makeAlternative({ slug: 'one', repo: 'https://github.com/acme/one' }),
      makeAlternative({ slug: 'two', repo: 'https://gitlab.com/acme/two' }),
      makeAlternative({ slug: 'three' }),
    ]);
    const stats = await refreshStats({
      catalog,
      fetcher: fixedFetcher({
        'acme/one': {
          kind: 'ok',
          repository: repositoryPayload,
          latestRelease: releasePayload,
        },
      }),
      now: fixedNow,
    });

    expect(stats.fetchedAt).toBe('2026-10-26T06:00:00.000Z');
    expect(stats.repositories.one).toEqual({
      status: 'ok',
      repo: 'https://github.com/acme/one',
      stars: 321,
      license: 'MIT',
      pushedAt: '2026-10-25T18:42:00Z',
      archived: false,
      latestRelease: { tag: 'v1.2.3', publishedAt: '2026-09-01T00:00:00Z' },
    });
    expect(stats.repositories.two).toEqual({
      status: 'skipped',
      repo: 'https://gitlab.com/acme/two',
      reason: 'not-github',
    });
    expect(stats.repositories.three).toBeUndefined();
    expect(Object.keys(stats.repositories)).toEqual(['one', 'two']);
  });

  it('records a repository without releases as a null release', async () => {
    const catalog = makeCatalog([
      makeAlternative({ slug: 'one', repo: 'https://github.com/acme/one' }),
    ]);
    const stats = await refreshStats({
      catalog,
      fetcher: fixedFetcher({
        'acme/one': { kind: 'ok', repository: repositoryPayload, latestRelease: null },
      }),
      now: fixedNow,
    });

    expect(stats.repositories.one).toMatchObject({ status: 'ok', latestRelease: null });
  });

  it('keeps archived repositories as valid data', async () => {
    const catalog = makeCatalog([
      makeAlternative({ slug: 'one', repo: 'https://github.com/acme/one' }),
    ]);
    const stats = await refreshStats({
      catalog,
      fetcher: fixedFetcher({
        'acme/one': {
          kind: 'ok',
          repository: { ...repositoryPayload, archived: true },
          latestRelease: null,
        },
      }),
      now: fixedNow,
    });

    expect(stats.repositories.one).toMatchObject({ status: 'ok', archived: true });
  });

  it('normalises an unrecognised licence to null', async () => {
    const catalog = makeCatalog([
      makeAlternative({ slug: 'one', repo: 'https://github.com/acme/one' }),
    ]);
    const stats = await refreshStats({
      catalog,
      fetcher: fixedFetcher({
        'acme/one': {
          kind: 'ok',
          repository: { ...repositoryPayload, license: { spdx_id: 'NOASSERTION' } },
          latestRelease: null,
        },
      }),
      now: fixedNow,
    });

    expect(stats.repositories.one).toMatchObject({ status: 'ok', license: null });
  });

  it('leaves a repository without a detected licence as null', async () => {
    const catalog = makeCatalog([
      makeAlternative({ slug: 'one', repo: 'https://github.com/acme/one' }),
    ]);
    const stats = await refreshStats({
      catalog,
      fetcher: fixedFetcher({
        'acme/one': {
          kind: 'ok',
          repository: { ...repositoryPayload, license: null },
          latestRelease: null,
        },
      }),
      now: fixedNow,
    });

    expect(stats.repositories.one).toMatchObject({ status: 'ok', license: null });
  });

  it('records not-found and failed requests as per-slug errors', async () => {
    const catalog = makeCatalog([
      makeAlternative({ slug: 'healthy', repo: 'https://github.com/acme/healthy' }),
      makeAlternative({ slug: 'missing', repo: 'https://github.com/acme/missing' }),
      makeAlternative({ slug: 'broken', repo: 'https://github.com/acme/broken' }),
    ]);
    const stats = await refreshStats({
      catalog,
      fetcher: fixedFetcher({
        'acme/healthy': { kind: 'ok', repository: repositoryPayload, latestRelease: null },
        'acme/missing': { kind: 'not-found' },
        'acme/broken': { kind: 'failed' },
      }),
      now: fixedNow,
    });

    expect(stats.repositories.healthy).toMatchObject({ status: 'ok' });
    expect(stats.repositories.missing).toEqual({
      status: 'error',
      repo: 'https://github.com/acme/missing',
      reason: 'not-found',
    });
    expect(stats.repositories.broken).toEqual({
      status: 'error',
      repo: 'https://github.com/acme/broken',
      reason: 'request-failed',
    });
  });

  it('aborts without writing when every repository request fails', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'free-alternatives-systemic-'));
    const path = join(directory, 'stats.json');

    try {
      writeStatsFile(path, sampleStats());
      const before = readFileSync(path, 'utf8');
      const catalog = makeCatalog([
        makeAlternative({ slug: 'one', repo: 'https://github.com/acme/one' }),
        makeAlternative({ slug: 'two', repo: 'https://github.com/acme/two' }),
      ]);

      await expect(
        refreshStats({
          catalog,
          fetcher: fixedFetcher({
            'acme/one': { kind: 'failed' },
            'acme/two': { kind: 'failed' },
          }),
          now: fixedNow,
        }),
      ).rejects.toThrow(/refusing to overwrite/i);

      expect(readFileSync(path, 'utf8')).toBe(before);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('never calls the GitHub fetcher for repositories on another host', async () => {
    const fetcher = vi.fn<RepositoryFetcher>();
    const catalog = makeCatalog([
      makeAlternative({ slug: 'one', repo: 'https://gitlab.com/acme/one' }),
    ]);

    await refreshStats({ catalog, fetcher, now: fixedNow });

    expect(fetcher).not.toHaveBeenCalled();
  });

  it('records a missing offline fixture as skipped', async () => {
    const catalog = makeCatalog([
      makeAlternative({ slug: 'one', repo: 'https://github.com/acme/one' }),
    ]);
    const stats = await refreshStats({
      catalog,
      fetcher: fixedFetcher({}),
      now: fixedNow,
    });

    expect(stats.repositories.one).toEqual({
      status: 'skipped',
      repo: 'https://github.com/acme/one',
      reason: 'offline-fixture-missing',
    });
  });

  it('rejects malformed repository data loudly', async () => {
    const catalog = makeCatalog([
      makeAlternative({ slug: 'one', repo: 'https://github.com/acme/one' }),
    ]);

    await expect(
      refreshStats({
        catalog,
        fetcher: fixedFetcher({
          'acme/one': {
            kind: 'ok',
            repository: { ...repositoryPayload, stargazers_count: 'many' },
            latestRelease: null,
          },
        }),
        now: fixedNow,
      }),
    ).rejects.toBeInstanceOf(MalformedResponseError);
  });

  it('rejects a malformed latest release loudly', async () => {
    const catalog = makeCatalog([
      makeAlternative({ slug: 'one', repo: 'https://github.com/acme/one' }),
    ]);

    await expect(
      refreshStats({
        catalog,
        fetcher: fixedFetcher({
          'acme/one': {
            kind: 'ok',
            repository: repositoryPayload,
            latestRelease: { tag_name: '' },
          },
        }),
        now: fixedNow,
      }),
    ).rejects.toBeInstanceOf(MalformedResponseError);
  });

  it('rejects a latest release without a publish date loudly', async () => {
    const catalog = makeCatalog([
      makeAlternative({ slug: 'one', repo: 'https://github.com/acme/one' }),
    ]);

    await expect(
      refreshStats({
        catalog,
        fetcher: fixedFetcher({
          'acme/one': {
            kind: 'ok',
            repository: repositoryPayload,
            latestRelease: { tag_name: 'v1', published_at: null, created_at: null },
          },
        }),
        now: fixedNow,
      }),
    ).rejects.toBeInstanceOf(MalformedResponseError);
  });
});

describe('createGitHubFetcher', () => {
  const target = { owner: 'acme', repo: 'one', fullName: 'acme/one' };

  function fetchQueue() {
    return vi.fn<typeof fetch>(async () => {
      throw new Error('Unexpected GitHub request');
    });
  }

  it('sends the workflow token and a descriptive user agent', async () => {
    const fetchImpl = fetchQueue();
    fetchImpl.mockResolvedValueOnce(jsonResponse(repositoryPayload));
    fetchImpl.mockResolvedValueOnce(jsonResponse(releasePayload));

    await createGitHubFetcher({ token: 'workflow-token', fetchImpl })(target);

    const [, init] = fetchImpl.mock.calls[0] ?? [];

    expect(init?.headers).toMatchObject({
      accept: 'application/vnd.github+json',
      authorization: 'Bearer workflow-token',
      'user-agent': REFRESH_USER_AGENT,
    });
  });

  it('retries a rate-limited 403 after Retry-After', async () => {
    const fetchImpl = fetchQueue();
    const sleep = vi.fn(() => Promise.resolve());

    fetchImpl
      .mockResolvedValueOnce(
        jsonResponse(
          { message: 'API rate limit exceeded' },
          {
            status: 403,
            headers: { 'x-ratelimit-remaining': '0', 'retry-after': '2' },
          },
        ),
      )
      .mockResolvedValueOnce(jsonResponse(repositoryPayload))
      .mockResolvedValueOnce(jsonResponse(releasePayload));

    const outcome = await createGitHubFetcher({
      token: 'workflow-token',
      fetchImpl,
      sleep,
      maxAttempts: 3,
    })(target);

    expect(outcome.kind).toBe('ok');
    expect(sleep).toHaveBeenCalledWith(2_000);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('retries a 429 rate limit', async () => {
    const fetchImpl = fetchQueue();
    const sleep = vi.fn(() => Promise.resolve());

    fetchImpl
      .mockResolvedValueOnce(
        jsonResponse(
          { message: 'Too many requests' },
          { status: 429, headers: { 'retry-after': '1' } },
        ),
      )
      .mockResolvedValueOnce(jsonResponse(repositoryPayload))
      .mockResolvedValueOnce(jsonResponse(releasePayload));

    const outcome = await createGitHubFetcher({
      token: 'workflow-token',
      fetchImpl,
      sleep,
      maxAttempts: 3,
    })(target);

    expect(outcome.kind).toBe('ok');
    expect(sleep).toHaveBeenCalledWith(1_000);
  });

  it('waits until the reset time when Retry-After is absent', async () => {
    const fetchImpl = fetchQueue();
    const sleep = vi.fn(() => Promise.resolve());

    fetchImpl
      .mockResolvedValueOnce(
        jsonResponse(
          { message: 'API rate limit exceeded' },
          { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '10' } },
        ),
      )
      .mockResolvedValueOnce(jsonResponse(repositoryPayload))
      .mockResolvedValueOnce(jsonResponse(releasePayload));

    const outcome = await createGitHubFetcher({
      token: 'workflow-token',
      fetchImpl,
      sleep,
      now: () => 0,
      maxAttempts: 3,
    })(target);

    expect(outcome.kind).toBe('ok');
    expect(sleep).toHaveBeenCalledWith(11_000);
  });

  it('aborts when the rate-limit reset is beyond the allowed wait', async () => {
    const fetchImpl = fetchQueue();
    const sleep = vi.fn(() => Promise.resolve());

    fetchImpl.mockResolvedValueOnce(
      jsonResponse(
        { message: 'API rate limit exceeded' },
        { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '10000' } },
      ),
    );

    await expect(
      createGitHubFetcher({
        token: 'workflow-token',
        fetchImpl,
        sleep,
        now: () => 0,
        maxAttempts: 3,
      })(target),
    ).rejects.toBeInstanceOf(GitHubRateLimitError);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('aborts after exhausting the rate-limit retries', async () => {
    const fetchImpl = fetchQueue();
    const sleep = vi.fn(() => Promise.resolve());
    const limited = () =>
      jsonResponse(
        { message: 'API rate limit exceeded' },
        { status: 403, headers: { 'x-ratelimit-remaining': '0', 'retry-after': '0' } },
      );

    fetchImpl.mockResolvedValueOnce(limited()).mockResolvedValueOnce(limited());

    await expect(
      createGitHubFetcher({
        token: 'workflow-token',
        fetchImpl,
        sleep,
        maxAttempts: 2,
      })(target),
    ).rejects.toBeInstanceOf(GitHubRateLimitError);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it('aborts when the token is rejected', async () => {
    const fetchImpl = fetchQueue();
    fetchImpl.mockResolvedValueOnce(jsonResponse({ message: 'Bad credentials' }, { status: 401 }));

    await expect(
      createGitHubFetcher({ token: 'workflow-token', fetchImpl })(target),
    ).rejects.toBeInstanceOf(GitHubAuthError);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('aborts when a bare 403 rejects the token permissions', async () => {
    const fetchImpl = fetchQueue();
    fetchImpl.mockResolvedValueOnce(
      jsonResponse({ message: 'Resource not accessible by integration' }, { status: 403 }),
    );

    await expect(
      createGitHubFetcher({ token: 'workflow-token', fetchImpl })(target),
    ).rejects.toThrow(/rejected the workflow token/i);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('retries server errors with backoff', async () => {
    const fetchImpl = fetchQueue();
    const sleep = vi.fn(() => Promise.resolve());

    fetchImpl
      .mockResolvedValueOnce(jsonResponse({ message: 'Server error' }, { status: 500 }))
      .mockResolvedValueOnce(jsonResponse({ message: 'Server error' }, { status: 502 }))
      .mockResolvedValueOnce(jsonResponse(repositoryPayload))
      .mockResolvedValueOnce(jsonResponse(releasePayload));

    const outcome = await createGitHubFetcher({
      token: 'workflow-token',
      fetchImpl,
      sleep,
      maxAttempts: 3,
      baseDelayMs: 100,
    })(target);

    expect(outcome.kind).toBe('ok');
    expect(sleep.mock.calls).toEqual([[100], [200]]);
  });

  it('records a persistent server error as a failed request', async () => {
    const fetchImpl = fetchQueue();
    const sleep = vi.fn(() => Promise.resolve());

    fetchImpl
      .mockResolvedValueOnce(jsonResponse({ message: 'Server error' }, { status: 500 }))
      .mockResolvedValueOnce(jsonResponse({ message: 'Server error' }, { status: 500 }));

    const outcome = await createGitHubFetcher({
      token: 'workflow-token',
      fetchImpl,
      sleep,
      maxAttempts: 2,
      baseDelayMs: 100,
    })(target);

    expect(outcome).toEqual({ kind: 'failed' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('does not retry a 404', async () => {
    const fetchImpl = fetchQueue();
    fetchImpl.mockResolvedValueOnce(jsonResponse({ message: 'Not Found' }, { status: 404 }));

    const outcome = await createGitHubFetcher({ token: 'workflow-token', fetchImpl })(target);

    expect(outcome).toEqual({ kind: 'not-found' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('treats an unreadable response body as a failed request', async () => {
    const fetchImpl = fetchQueue();
    fetchImpl.mockResolvedValueOnce(new Response('not json', { status: 200 }));

    const outcome = await createGitHubFetcher({ token: 'workflow-token', fetchImpl })(target);

    expect(outcome).toEqual({ kind: 'failed' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

describe('stats files', () => {
  const directory = mkdtempSync(join(tmpdir(), 'free-alternatives-refresh-'));

  afterAll(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it('writes deterministic JSON with sorted keys and a trailing newline', () => {
    const path = join(directory, 'deterministic.json');
    writeStatsFile(path, sampleStats());

    const contents = readFileSync(path, 'utf8');

    expect(contents.endsWith('\n')).toBe(true);
    expect(Object.keys(JSON.parse(contents).repositories)).toEqual(['alpha', 'zeta']);
    expect(serializeStats(sampleStats())).toBe(contents);
  });

  it('leaves the file untouched when only fetchedAt changes', () => {
    const path = join(directory, 'no-op.json');
    writeStatsFile(path, sampleStats());
    const contents = readFileSync(path, 'utf8');

    const result = writeStatsIfChanged(
      path,
      sampleStats({ fetchedAt: '2026-10-27T06:00:00.000Z' }),
    );

    expect(result.changed).toBe(false);
    expect(readFileSync(path, 'utf8')).toBe(contents);
  });

  it('ignores repository key order when deciding whether to write', () => {
    const previous = sampleStats();
    const reordered: Stats = {
      ...previous,
      repositories: Object.fromEntries(Object.entries(previous.repositories).reverse()),
    };

    expect(statsChanged(previous, reordered)).toBe(false);
  });

  it('writes and advances fetchedAt when repository metadata changes', () => {
    const path = join(directory, 'changed.json');
    writeStatsFile(path, sampleStats());

    const next = sampleStats({ stars: 99, fetchedAt: '2026-10-27T06:00:00.000Z' });
    const result = writeStatsIfChanged(path, next);

    expect(result.changed).toBe(true);
    expect(readStatsFile(path)).toEqual(next);
  });

  it('replaces an invalid existing file', () => {
    const path = join(directory, 'invalid.json');
    writeFileSync(path, '{"schemaVersion":1}\n', 'utf8');

    const result = writeStatsIfChanged(path, sampleStats());

    expect(result.changed).toBe(true);
    expect(readStatsFile(path)).toEqual(sampleStats());
  });

  it('returns null for a missing file', () => {
    expect(readStatsFile(join(directory, 'absent.json'))).toBeNull();
  });
});

describe('refresh CLI', () => {
  const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));
  const directory = mkdtempSync(join(tmpdir(), 'free-alternatives-cli-'));

  afterAll(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it('runs offline under Node and reports a no-op on the second run', () => {
    const out = join(directory, 'stats.json');
    const args = ['scripts/refresh.ts', '--offline', '--out', out];
    const options = { cwd: repositoryRoot, encoding: 'utf8' as const };

    const first = execFileSync(process.execPath, args, options);
    const stats = statsSchema.parse(JSON.parse(readFileSync(out, 'utf8')));

    expect(first).toContain('Updated');
    expect(stats.repositories.penpot).toMatchObject({ status: 'ok', stars: 41_930 });

    const second = execFileSync(process.execPath, args, options);

    expect(second).toContain('No metadata changes');
  });
});

describe('refresh safety', () => {
  const directory = mkdtempSync(join(tmpdir(), 'free-alternatives-catalog-'));

  afterAll(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it('leaves the editorial catalog byte-for-byte unchanged', async () => {
    const catalogPath = new URL('../data/alternatives.json', import.meta.url);
    const before = readFileSync(catalogPath, 'utf8');
    const catalog = catalogSchema.parse(JSON.parse(before));

    const stats = await refreshStats({
      catalog,
      fetcher: async () => ({ kind: 'unavailable' }),
      now: fixedNow,
    });
    writeStatsIfChanged(join(directory, 'catalog-run.json'), stats);

    expect(readFileSync(catalogPath, 'utf8')).toBe(before);
    expect(JSON.stringify(stats)).not.toContain('"description"');
  });

  it('replays the committed offline fixtures', async () => {
    const fixtures = fixtureSetSchema.parse(
      JSON.parse(readFileSync(new URL('../fixtures/refresh/github.json', import.meta.url), 'utf8')),
    );
    const catalog = makeCatalog([
      makeAlternative({ slug: 'penpot', repo: 'https://github.com/penpot/penpot' }),
      makeAlternative({ slug: 'missing', repo: 'https://github.com/acme/missing' }),
    ]);

    const stats = await refreshStats({
      catalog,
      fetcher: createFixtureFetcher(fixtures),
      now: fixedNow,
    });

    expect(stats.repositories.penpot).toMatchObject({
      status: 'ok',
      stars: 41_930,
      license: 'MPL-2.0',
      latestRelease: { tag: '2.10.0' },
    });
    expect(stats.repositories.missing).toEqual({
      status: 'skipped',
      repo: 'https://github.com/acme/missing',
      reason: 'offline-fixture-missing',
    });
  });
});
