import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
  buildStaticReport,
  collectOutboundLinks,
  isReportPassing,
  renderMarkdownReport,
  renderTextReport,
} from '../src/lib/catalog-check.ts';
import { checkLinks, DEFAULT_ALLOWED_HOSTS, type AllowlistedHost } from '../src/lib/link-check.ts';

const DEFAULT_CATALOG = 'data/alternatives.json';
const DEFAULT_STALE_DAYS = 180;
const DEFAULT_MIN_ALTERNATIVES = 2;
const DEFAULT_MAX_DEAD = 5;
const DEFAULT_TIMEOUT_MS = 8_000;
const DEFAULT_CONCURRENCY = 8;

function numberOption(value: unknown, fallback: number, label: string): number {
  if (value === undefined) {
    return fallback;
  }

  if (typeof value !== 'string') {
    throw new Error(`${label} must be a number.`);
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    throw new Error(`${label} must be a number.`);
  }

  return parsed;
}

function stringOption(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function allowlistOption(values: readonly string[]): AllowlistedHost[] {
  const reviewedAt = new Date().toISOString().slice(0, 10);

  return values.map((value) => {
    const [host = '', ...reason] = value.split('=');
    const normalized = host.trim();

    if (!normalized) {
      throw new Error(`Invalid --allow-host value "${value}"; use host or host=reason.`);
    }

    return {
      host: normalized,
      reason: reason.join('=').trim() || 'configured with --allow-host',
      reviewedAt,
    };
  });
}

async function main() {
  const { values } = parseArgs({
    options: {
      catalog: { type: 'string', default: DEFAULT_CATALOG },
      today: { type: 'string' },
      'stale-days': { type: 'string' },
      'min-alternatives': { type: 'string' },
      links: { type: 'boolean', default: false },
      'max-dead': { type: 'string' },
      'timeout-ms': { type: 'string' },
      concurrency: { type: 'string' },
      'allow-host': { type: 'string', multiple: true, default: [] },
      report: { type: 'string' },
    },
  });

  const catalogPath = stringOption(values.catalog, DEFAULT_CATALOG);
  const raw: unknown = JSON.parse(readFileSync(catalogPath, 'utf8'));
  const report = buildStaticReport(raw, {
    catalogPath,
    today: values.today,
    staleDays: numberOption(values['stale-days'], DEFAULT_STALE_DAYS, '--stale-days'),
    minAlternatives: numberOption(
      values['min-alternatives'],
      DEFAULT_MIN_ALTERNATIVES,
      '--min-alternatives',
    ),
  });

  const links = values.links
    ? await checkLinks(collectOutboundLinks(raw), {
        maxDead: numberOption(values['max-dead'], DEFAULT_MAX_DEAD, '--max-dead'),
        timeoutMs: numberOption(values['timeout-ms'], DEFAULT_TIMEOUT_MS, '--timeout-ms'),
        concurrency: numberOption(values.concurrency, DEFAULT_CONCURRENCY, '--concurrency'),
        allowedHosts: [...DEFAULT_ALLOWED_HOSTS, ...allowlistOption(values['allow-host'])],
      })
    : undefined;

  console.log(renderTextReport(report, links));

  if (values.report) {
    const reportPath = resolve(values.report);
    mkdirSync(dirname(reportPath), { recursive: true });
    writeFileSync(reportPath, `${renderMarkdownReport(report, links)}\n`);
    console.log(`\nWrote ${values.report}`);
  }

  if (!isReportPassing(report, links)) {
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Catalog check failed: ${message}`);
  process.exitCode = 1;
});
