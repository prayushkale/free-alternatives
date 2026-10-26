import { describe, expect, it } from 'vitest';
import type { OutboundLink } from '../src/lib/catalog-check.ts';
import { checkLinks, type FetchLike } from '../src/lib/link-check.ts';

type FetchCall = { url: string; method: string | undefined };

const website: OutboundLink = {
  url: 'https://example.test',
  entry: 'alternatives[0] (example)',
  field: 'website',
};

function mockFetch(
  handler: (url: string, init: RequestInit | undefined, call: number) => Promise<Response>,
): { fetchImpl: FetchLike; calls: FetchCall[] } {
  const calls: FetchCall[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    calls.push({ url, method: init?.method });

    return handler(url, init, calls.length);
  };

  return { fetchImpl, calls };
}

function respondWith(status: number): Promise<Response> {
  return Promise.resolve(new Response(null, { status }));
}

describe('checkLinks', () => {
  it('classifies a successful HEAD request as ok', async () => {
    const { fetchImpl, calls } = mockFetch(() => respondWith(200));

    const report = await checkLinks([website], { fetch: fetchImpl, timeoutMs: 100 });

    expect(report.ok).toBe(1);
    expect(report.dead).toBe(0);
    expect(report.pass).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe('HEAD');
  });

  it('reports a dead url with its entry and field', async () => {
    const { fetchImpl } = mockFetch(() => respondWith(404));

    const report = await checkLinks([website], { fetch: fetchImpl, maxDead: 0 });

    expect(report.dead).toBe(1);
    expect(report.pass).toBe(false);
    expect(report.failures[0]).toMatchObject({ url: website.url, status: 404 });
    expect(report.failures[0]?.occurrences).toContainEqual(website);
  });

  it('passes when dead links are within the agreed threshold', async () => {
    const { fetchImpl } = mockFetch(() => respondWith(404));

    const report = await checkLinks([website], { fetch: fetchImpl, maxDead: 1 });

    expect(report.dead).toBe(1);
    expect(report.pass).toBe(true);
  });

  it('fails when dead links exceed the agreed threshold', async () => {
    const second: OutboundLink = {
      url: 'https://second.example',
      entry: 'alternatives[1] (second)',
      field: 'website',
    };
    const { fetchImpl } = mockFetch(() => respondWith(404));

    const report = await checkLinks([website, second], { fetch: fetchImpl, maxDead: 1 });

    expect(report.dead).toBe(2);
    expect(report.pass).toBe(false);
  });

  it('treats a forbidden response as blocked rather than dead', async () => {
    const { fetchImpl } = mockFetch(() => respondWith(403));

    const report = await checkLinks([website], { fetch: fetchImpl, maxDead: 0 });

    expect(report.blocked).toBe(1);
    expect(report.dead).toBe(0);
    expect(report.pass).toBe(true);
    expect(report.blockedHosts).toContain('example.test');
  });

  it('does not request a host on the allowlist', async () => {
    const { fetchImpl, calls } = mockFetch(() => respondWith(500));

    const report = await checkLinks([website], {
      fetch: fetchImpl,
      allowedHosts: [
        { host: 'example.test', reason: 'blocks automated requests', reviewedAt: '2026-10-26' },
      ],
    });

    expect(calls).toHaveLength(0);
    expect(report.allowed).toBe(1);
    expect(report.dead).toBe(0);
    expect(report.pass).toBe(true);
    expect(report.allowedHosts).toContain('example.test');
  });

  it('checks a shared url once but reports every occurrence', async () => {
    const source: OutboundLink = { ...website, field: 'sourceUrl' };
    const { fetchImpl, calls } = mockFetch(() => respondWith(404));

    const report = await checkLinks([website, source], { fetch: fetchImpl, maxDead: 0 });

    expect(calls).toHaveLength(1);
    expect(report.failures[0]?.occurrences).toHaveLength(2);
  });

  it('falls back to GET when the host rejects HEAD', async () => {
    const { fetchImpl, calls } = mockFetch((_url, init) =>
      respondWith(init?.method === 'HEAD' ? 405 : 200),
    );

    const report = await checkLinks([website], { fetch: fetchImpl, timeoutMs: 100 });

    expect(calls.map((call) => call.method)).toEqual(['HEAD', 'GET']);
    expect(report.ok).toBe(1);
  });

  it('records a timeout as skipped rather than dead', async () => {
    const timeout = new Error('The operation was aborted due to timeout');
    timeout.name = 'TimeoutError';
    const { fetchImpl, calls } = mockFetch(() => Promise.reject(timeout));

    const report = await checkLinks([website], { fetch: fetchImpl, timeoutMs: 100, maxDead: 0 });

    expect(report.skipped).toBe(1);
    expect(report.dead).toBe(0);
    expect(report.pass).toBe(true);
    expect(report.skippedLinks[0]?.detail).toContain('timeout');
    expect(report.skippedLinks[0]?.occurrences).toContainEqual(website);
    expect(calls).toHaveLength(2);
  });

  it('records a server error as skipped after one retry', async () => {
    const { fetchImpl, calls } = mockFetch(() => respondWith(503));

    const report = await checkLinks([website], { fetch: fetchImpl, maxDead: 0 });

    expect(calls).toHaveLength(2);
    expect(report.skipped).toBe(1);
    expect(report.dead).toBe(0);
    expect(report.pass).toBe(true);
    expect(report.skippedLinks[0]?.status).toBe(503);
  });

  it('treats a gone response as dead', async () => {
    const { fetchImpl } = mockFetch(() => respondWith(410));

    const report = await checkLinks([website], { fetch: fetchImpl, maxDead: 0 });

    expect(report.dead).toBe(1);
    expect(report.failures[0]?.status).toBe(410);
  });

  it('records an unexpected client error as skipped rather than dead', async () => {
    const { fetchImpl } = mockFetch(() => respondWith(451));

    const report = await checkLinks([website], { fetch: fetchImpl, maxDead: 0 });

    expect(report.dead).toBe(0);
    expect(report.skipped).toBe(1);
    expect(report.pass).toBe(true);
    expect(report.skippedLinks[0]?.status).toBe(451);
  });

  it('treats a connect failure as dead', async () => {
    const { fetchImpl } = mockFetch(() => Promise.reject(new Error('ECONNREFUSED')));

    const report = await checkLinks([website], { fetch: fetchImpl, maxDead: 0 });

    expect(report.dead).toBe(1);
    expect(report.skipped).toBe(0);
    expect(report.pass).toBe(false);
    expect(report.failures[0]?.detail).toContain('ECONNREFUSED');
  });

  it('retries a network error once before succeeding', async () => {
    let attempt = 0;
    const { fetchImpl, calls } = mockFetch(() => {
      attempt += 1;

      if (attempt === 1) {
        return Promise.reject(new Error('ECONNRESET'));
      }

      return respondWith(200);
    });

    const report = await checkLinks([website], { fetch: fetchImpl, timeoutMs: 100 });

    expect(report.ok).toBe(1);
    expect(calls).toHaveLength(2);
  });

  it('passes an empty catalog without checking anything', async () => {
    const { fetchImpl, calls } = mockFetch(() => respondWith(200));

    const report = await checkLinks([], { fetch: fetchImpl });

    expect(report.checked).toBe(0);
    expect(report.pass).toBe(true);
    expect(calls).toHaveLength(0);
  });
});
