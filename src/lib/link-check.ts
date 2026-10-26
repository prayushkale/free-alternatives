import type { OutboundLink } from './catalog-check.ts';

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export type LinkFailure = {
  url: string;
  status: number | null;
  detail: string;
  occurrences: OutboundLink[];
};

export type LinkReport = {
  total: number;
  checked: number;
  ok: number;
  dead: number;
  blocked: number;
  skipped: number;
  allowed: number;
  maxDead: number;
  pass: boolean;
  failures: LinkFailure[];
  skippedLinks: LinkFailure[];
  blockedHosts: string[];
  allowedHosts: string[];
};

export type AllowlistedHost = {
  host: string;
  reason: string;
  reviewedAt: string;
};

export type LinkCheckOptions = {
  fetch?: FetchLike;
  timeoutMs?: number;
  concurrency?: number;
  allowedHosts?: readonly AllowlistedHost[];
  maxDead?: number;
};

const DEFAULT_TIMEOUT_MS = 8_000;
const DEFAULT_CONCURRENCY = 8;
const DEFAULT_MAX_DEAD = 5;
const USER_AGENT = 'free-alternatives-catalog-check/1.0';

export const DEFAULT_ALLOWED_HOSTS: readonly AllowlistedHost[] = [];

type Outcome = 'ok' | 'dead' | 'blocked' | 'skipped';

type Attempt = { response: Response } | { error: unknown };

type Classification = {
  outcome: Outcome;
  status: number | null;
  detail: string;
};

function assertPositiveInteger(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${label} must be a positive integer.`);
  }
}

function hostOf(url: string): string | undefined {
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return undefined;
  }
}

async function request(
  fetchImpl: FetchLike,
  url: string,
  method: 'HEAD' | 'GET',
  timeoutMs: number,
): Promise<Attempt> {
  try {
    const response = await fetchImpl(url, {
      method,
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'user-agent': USER_AGENT,
        ...(method === 'GET' ? { range: 'bytes=0-0' } : {}),
      },
    });

    return { response };
  } catch (error) {
    return { error };
  }
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
}

function describeError(error: unknown): string {
  if (error instanceof Error) {
    if (isTimeout(error)) {
      return 'timeout';
    }

    return error.message || error.name;
  }

  return String(error);
}

function classifyError(error: unknown): Classification {
  if (isTimeout(error)) {
    return { outcome: 'skipped', status: null, detail: 'timeout' };
  }

  return { outcome: 'dead', status: null, detail: `request failed: ${describeError(error)}` };
}

function classifyStatus(status: number): Classification {
  if (status >= 200 && status < 400) {
    return { outcome: 'ok', status, detail: `HTTP ${status}` };
  }

  if (status === 401 || status === 403 || status === 429) {
    return { outcome: 'blocked', status, detail: `HTTP ${status}` };
  }

  if (status === 404 || status === 410) {
    return { outcome: 'dead', status, detail: `HTTP ${status}` };
  }

  if (status === 405 || status === 501) {
    return { outcome: 'skipped', status, detail: `HTTP ${status} (method not allowed)` };
  }

  if (status >= 500) {
    return { outcome: 'skipped', status, detail: `HTTP ${status} (server error)` };
  }

  return { outcome: 'skipped', status, detail: `HTTP ${status} (not counted as dead)` };
}

async function classify(
  fetchImpl: FetchLike,
  url: string,
  timeoutMs: number,
): Promise<Classification> {
  let attempt = await request(fetchImpl, url, 'HEAD', timeoutMs);

  if ('error' in attempt) {
    attempt = await request(fetchImpl, url, 'HEAD', timeoutMs);
  }

  if ('error' in attempt) {
    return classifyError(attempt.error);
  }

  let response = attempt.response;

  if (response.status === 405 || response.status === 501) {
    const fallback = await request(fetchImpl, url, 'GET', timeoutMs);

    if ('error' in fallback) {
      return classifyError(fallback.error);
    }

    response = fallback.response;
  } else if (response.status >= 500) {
    const retry = await request(fetchImpl, url, 'HEAD', timeoutMs);

    if ('error' in retry) {
      return classifyError(retry.error);
    }

    response = retry.response;
  }

  await response.body?.cancel();

  return classifyStatus(response.status);
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;

  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      const item = items[index];

      if (item === undefined) {
        return;
      }

      results[index] = await worker(item);
    }
  });

  await Promise.all(runners);

  return results;
}

export async function checkLinks(
  links: readonly OutboundLink[],
  options: LinkCheckOptions = {},
): Promise<LinkReport> {
  const fetchImpl = options.fetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
  const maxDead = options.maxDead ?? DEFAULT_MAX_DEAD;

  assertPositiveInteger(timeoutMs, 'timeoutMs');
  assertPositiveInteger(concurrency, 'concurrency');

  if (!Number.isInteger(maxDead) || maxDead < 0) {
    throw new Error('maxDead must be a non-negative integer.');
  }

  const allowed = new Map(
    (options.allowedHosts ?? []).map((entry) => [entry.host.trim().toLowerCase(), entry]),
  );
  const occurrences = new Map<string, OutboundLink[]>();

  for (const link of links) {
    const existing = occurrences.get(link.url);

    if (existing) {
      existing.push(link);
    } else {
      occurrences.set(link.url, [link]);
    }
  }

  const urls = [...occurrences.keys()];
  const results = await mapWithConcurrency(urls, concurrency, async (url) => {
    const host = hostOf(url);
    const allowlistEntry = host ? allowed.get(host) : undefined;

    if (allowlistEntry) {
      return {
        url,
        outcome: 'allowed' as const,
        status: null,
        detail: `allowlisted until ${allowlistEntry.reviewedAt}: ${allowlistEntry.reason}`,
      };
    }

    const classification = await classify(fetchImpl, url, timeoutMs);

    return { url, ...classification };
  });

  const failures: LinkFailure[] = [];
  const skippedLinks: LinkFailure[] = [];
  const blockedHosts = new Set<string>();
  const allowedHosts = new Set<string>();
  let ok = 0;
  let dead = 0;
  let blocked = 0;
  let skipped = 0;
  let allowedCount = 0;

  for (const result of results) {
    if (result.outcome === 'ok') {
      ok += 1;
      continue;
    }

    if (result.outcome === 'dead') {
      dead += 1;
      failures.push({
        url: result.url,
        status: result.status,
        detail: result.detail,
        occurrences: occurrences.get(result.url) ?? [],
      });
      continue;
    }

    if (result.outcome === 'skipped') {
      skipped += 1;
      skippedLinks.push({
        url: result.url,
        status: result.status,
        detail: result.detail,
        occurrences: occurrences.get(result.url) ?? [],
      });
      continue;
    }

    if (result.outcome === 'blocked') {
      blocked += 1;
      const host = hostOf(result.url);

      if (host) {
        blockedHosts.add(host);
      }

      continue;
    }

    allowedCount += 1;
    const host = hostOf(result.url);

    if (host) {
      allowedHosts.add(host);
    }
  }

  return {
    total: urls.length,
    checked: urls.length - allowedCount,
    ok,
    dead,
    blocked,
    skipped,
    allowed: allowedCount,
    maxDead,
    pass: dead <= maxDead,
    failures,
    skippedLinks,
    blockedHosts: [...blockedHosts].sort(),
    allowedHosts: [...allowedHosts].sort(),
  };
}
