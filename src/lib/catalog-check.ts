import { catalogSchema } from './schema.ts';
import type { LinkFailure, LinkReport } from './link-check.ts';

export type ReportIssue = {
  entry: string;
  field: string;
  message: string;
  daysOld?: number;
};

export type OutboundLink = {
  url: string;
  entry: string;
  field: string;
};

export type StaticReport = {
  generatedAt: string;
  catalogPath: string;
  paidToolCount: number;
  alternativeCount: number;
  outboundLinkCount: number;
  staleDays: number;
  minAlternatives: number;
  schema: ReportIssue[];
  duplicates: ReportIssue[];
  provenance: ReportIssue[];
  stale: ReportIssue[];
  coverage: ReportIssue[];
  pass: boolean;
};

export type StaticCheckOptions = {
  catalogPath?: string;
  today?: string;
  staleDays?: number;
  minAlternatives?: number;
};

type UnknownRecord = Record<string, unknown>;
type PathSegment = string | number;
type CollectionName = 'paidTools' | 'alternatives';
type CatalogIssue = Extract<
  ReturnType<typeof catalogSchema.safeParse>,
  { success: false }
>['error']['issues'][number];

const DEFAULT_CATALOG_PATH = 'data/alternatives.json';
const DEFAULT_STALE_DAYS = 180;
const DEFAULT_MIN_ALTERNATIVES = 2;
const STALE_PREVIEW_LIMIT = 10;
const DAY_MS = 86_400_000;
const OUTBOUND_FIELDS = ['website', 'repo', 'sourceUrl'] as const;
const PROVENANCE_FIELDS = ['sourceUrl', 'verifiedAt'] as const;

function asRecord(value: unknown): UnknownRecord | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as UnknownRecord)
    : undefined;
}

function asArray(value: unknown): unknown[] | undefined {
  return Array.isArray(value) ? value : undefined;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function collection(raw: unknown, name: CollectionName): unknown[] {
  return asArray(asRecord(raw)?.[name]) ?? [];
}

function entryLabel(name: CollectionName | 'catalog', index: number, item: unknown): string {
  if (name === 'catalog') {
    return 'catalog';
  }

  const record = asRecord(item);
  const id = asString(record?.slug) ?? asString(record?.name);

  return id ? `${name}[${index}] (${id})` : `${name}[${index}]`;
}

function formatField(segments: readonly PathSegment[]): string {
  return segments.reduce<string>((field, segment) => {
    if (typeof segment === 'number') {
      return `${field}[${segment}]`;
    }

    return field ? `${field}.${segment}` : segment;
  }, '');
}

function normalizePath(path: readonly PropertyKey[]): PathSegment[] {
  return path.filter((segment): segment is PathSegment => typeof segment !== 'symbol');
}

function describePath(
  raw: unknown,
  path: readonly PathSegment[],
): { entry: string; field: string } {
  const [head, index, ...rest] = path;

  if ((head === 'paidTools' || head === 'alternatives') && typeof index === 'number') {
    const items = collection(raw, head);

    return {
      entry: entryLabel(head, index, items[index]),
      field: formatField(rest) || '(entry)',
    };
  }

  return { entry: 'catalog', field: formatField(path) || '(root)' };
}

function valueAtPath(raw: unknown, path: readonly PathSegment[]): unknown {
  let current: unknown = raw;

  for (const segment of path) {
    if (typeof segment === 'number') {
      const values = asArray(current);

      if (!values) {
        return undefined;
      }

      current = values[segment];
    } else {
      const record = asRecord(current);

      if (!record) {
        return undefined;
      }

      current = record[segment];
    }
  }

  return current;
}

function isProvenancePath(path: readonly PathSegment[]): boolean {
  const last = path[path.length - 1];

  return last === 'sourceUrl' || last === 'verifiedAt';
}

function isMissingProvenance(raw: unknown, path: readonly PathSegment[]): boolean {
  if (!isProvenancePath(path)) {
    return false;
  }

  const value = valueAtPath(raw, path);

  return typeof value !== 'string' || value.trim() === '';
}

function issueFromZod(raw: unknown, issue: CatalogIssue): ReportIssue[] {
  if (issue.message.startsWith('Duplicate ')) {
    return [];
  }

  const path = normalizePath(issue.path);
  const { entry, field } = describePath(raw, path);

  if (issue.code === 'unrecognized_keys') {
    return issue.keys.map((key) => ({
      entry,
      field: field === '(entry)' || field === '(root)' ? key : `${field}.${key}`,
      message: 'Unrecognized field',
    }));
  }

  return [{ entry, field, message: issue.message }];
}

function findDuplicates(raw: unknown): ReportIssue[] {
  const rules = [
    { collection: 'paidTools' as const, field: 'slug' as const, label: 'paid tool slug' },
    { collection: 'paidTools' as const, field: 'name' as const, label: 'paid tool name' },
    { collection: 'alternatives' as const, field: 'slug' as const, label: 'alternative slug' },
    { collection: 'alternatives' as const, field: 'name' as const, label: 'alternative name' },
    {
      collection: 'alternatives' as const,
      field: 'website' as const,
      label: 'alternative website',
    },
  ] satisfies ReadonlyArray<{
    collection: CollectionName;
    field: 'slug' | 'name' | 'website';
    label: string;
  }>;

  const issues: ReportIssue[] = [];

  for (const rule of rules) {
    const items = collection(raw, rule.collection);
    const seen = new Map<string, number>();

    items.forEach((item, index) => {
      const record = asRecord(item);
      const value = asString(record?.[rule.field]);

      if (!value) {
        return;
      }

      const key = value.toLowerCase();
      const previous = seen.get(key);

      if (previous === undefined) {
        seen.set(key, index);
        return;
      }

      issues.push({
        entry: entryLabel(rule.collection, index, item),
        field: rule.field,
        message: `Duplicate ${rule.label} "${value}" (first used by ${entryLabel(
          rule.collection,
          previous,
          items[previous],
        )})`,
      });
    });
  }

  return issues;
}

function findMissingProvenance(raw: unknown): ReportIssue[] {
  const issues: ReportIssue[] = [];

  collection(raw, 'alternatives').forEach((item, index) => {
    const record = asRecord(item);

    if (!record) {
      return;
    }

    for (const field of PROVENANCE_FIELDS) {
      const value = record[field];

      if (typeof value === 'string' && value.trim() !== '') {
        continue;
      }

      issues.push({
        entry: entryLabel('alternatives', index, item),
        field,
        message: `Missing required provenance field "${field}"`,
      });
    }
  });

  return issues;
}

function parseUtcDay(value: string): number | undefined {
  const timestamp = Date.parse(`${value}T00:00:00Z`);

  return Number.isNaN(timestamp) ? undefined : timestamp;
}

function findStale(raw: unknown, today: string, staleDays: number): ReportIssue[] {
  const todayTimestamp = parseUtcDay(today);

  if (todayTimestamp === undefined) {
    throw new Error(`Invalid report date "${today}"; use YYYY-MM-DD.`);
  }

  const issues: ReportIssue[] = [];

  collection(raw, 'alternatives').forEach((item, index) => {
    const record = asRecord(item);
    const verifiedAt = asString(record?.verifiedAt);

    if (!verifiedAt) {
      return;
    }

    const verifiedTimestamp = parseUtcDay(verifiedAt);

    if (verifiedTimestamp === undefined) {
      issues.push({
        entry: entryLabel('alternatives', index, item),
        field: 'verifiedAt',
        message: `Invalid verifiedAt date "${verifiedAt}"; freshness cannot be assessed`,
      });
      return;
    }

    const days = Math.floor((todayTimestamp - verifiedTimestamp) / DAY_MS);

    if (days <= staleDays) {
      return;
    }

    issues.push({
      entry: entryLabel('alternatives', index, item),
      field: 'verifiedAt',
      message: `Verified ${days} days ago; re-check the source and update verifiedAt (limit ${staleDays} days)`,
      daysOld: days,
    });
  });

  return issues;
}

function findCoverage(raw: unknown, minAlternatives: number): ReportIssue[] {
  const counts = new Map<string, number>();

  for (const item of collection(raw, 'alternatives')) {
    const record = asRecord(item);
    const replaces = asArray(record?.replaces);

    if (!replaces) {
      continue;
    }

    for (const slug of replaces) {
      if (typeof slug !== 'string') {
        continue;
      }

      counts.set(slug, (counts.get(slug) ?? 0) + 1);
    }
  }

  const issues: ReportIssue[] = [];

  collection(raw, 'paidTools').forEach((item, index) => {
    const record = asRecord(item);
    const slug = asString(record?.slug);

    if (!slug) {
      return;
    }

    const count = counts.get(slug) ?? 0;

    if (count >= minAlternatives) {
      return;
    }

    issues.push({
      entry: entryLabel('paidTools', index, item),
      field: 'alternatives',
      message: `Only ${count} alternative${count === 1 ? '' : 's'}; expected at least ${minAlternatives}`,
    });
  });

  return issues;
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function assertPositiveInteger(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${label} must be a positive integer.`);
  }
}

export function collectOutboundLinks(raw: unknown): OutboundLink[] {
  const links: OutboundLink[] = [];

  collection(raw, 'alternatives').forEach((item, index) => {
    const record = asRecord(item);

    if (!record) {
      return;
    }

    for (const field of OUTBOUND_FIELDS) {
      const url = asString(record[field]);

      if (!url) {
        continue;
      }

      links.push({ url, entry: entryLabel('alternatives', index, item), field });
    }
  });

  return links;
}

export function buildStaticReport(raw: unknown, options: StaticCheckOptions = {}): StaticReport {
  const generatedAt = options.today ?? todayUtc();
  const staleDays = options.staleDays ?? DEFAULT_STALE_DAYS;
  const minAlternatives = options.minAlternatives ?? DEFAULT_MIN_ALTERNATIVES;

  assertPositiveInteger(staleDays, 'staleDays');
  assertPositiveInteger(minAlternatives, 'minAlternatives');

  if (parseUtcDay(generatedAt) === undefined) {
    throw new Error(`Invalid report date "${generatedAt}"; use YYYY-MM-DD.`);
  }

  const schema: ReportIssue[] = [];
  const provenance: ReportIssue[] = [];
  const parsed = catalogSchema.safeParse(raw);

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const path = normalizePath(issue.path);

      if (isMissingProvenance(raw, path)) {
        continue;
      }

      const mapped = issueFromZod(raw, issue);

      if (isProvenancePath(path)) {
        provenance.push(...mapped);
      } else {
        schema.push(...mapped);
      }
    }
  }

  const duplicates = findDuplicates(raw);
  const missingProvenance = findMissingProvenance(raw);
  const provenanceIssues = [...missingProvenance, ...provenance];
  const stale = findStale(raw, generatedAt, staleDays);
  const coverage = findCoverage(raw, minAlternatives);
  const links = collectOutboundLinks(raw);

  return {
    generatedAt,
    catalogPath: options.catalogPath ?? DEFAULT_CATALOG_PATH,
    paidToolCount: collection(raw, 'paidTools').length,
    alternativeCount: collection(raw, 'alternatives').length,
    outboundLinkCount: new Set(links.map((link) => link.url)).size,
    staleDays,
    minAlternatives,
    schema,
    duplicates,
    provenance: provenanceIssues,
    stale,
    coverage,
    pass: schema.length === 0 && duplicates.length === 0 && provenanceIssues.length === 0,
  };
}

export function isReportPassing(report: StaticReport, links?: LinkReport): boolean {
  return report.pass && (links?.pass ?? true);
}

function appendIssues(
  lines: string[],
  issues: readonly ReportIssue[],
  severity: 'FAIL' | 'WARN',
): void {
  if (issues.length === 0) {
    lines.push('  none');
    return;
  }

  for (const issue of issues) {
    lines.push(`  ${severity}  ${issue.entry} · ${issue.field}: ${issue.message}`);
  }
}

function sortOldestFirst(issues: readonly ReportIssue[]): ReportIssue[] {
  return [...issues].sort((a, b) => (b.daysOld ?? 0) - (a.daysOld ?? 0));
}

function stalePreview(report: StaticReport): ReportIssue[] {
  return sortOldestFirst(report.stale).slice(0, STALE_PREVIEW_LIMIT);
}

export function renderTextReport(report: StaticReport, links?: LinkReport): string {
  const lines: string[] = [
    `Catalog report — ${report.generatedAt}`,
    `Catalog: ${report.catalogPath}`,
    `${report.paidToolCount} paid tools, ${report.alternativeCount} alternatives, ${report.outboundLinkCount} unique outbound URLs`,
    '',
    `Schema violations: ${report.schema.length}`,
  ];

  appendIssues(lines, report.schema, 'FAIL');
  lines.push('', `Duplicate values: ${report.duplicates.length}`);
  appendIssues(lines, report.duplicates, 'FAIL');
  lines.push('', `Missing provenance: ${report.provenance.length}`);
  appendIssues(lines, report.provenance, 'FAIL');

  const older = stalePreview(report);
  lines.push(
    '',
    `Staleness (verified more than ${report.staleDays} days ago): ${report.stale.length}`,
  );
  appendIssues(lines, older, 'WARN');

  if (report.stale.length > older.length) {
    lines.push(`  … and ${report.stale.length - older.length} more`);
  }

  lines.push(
    '',
    `Coverage (paid tools with fewer than ${report.minAlternatives} alternatives): ${report.coverage.length}`,
  );
  appendIssues(lines, report.coverage, 'WARN');
  lines.push('', 'Outbound links');

  if (!links) {
    lines.push('  not checked (run npm run data:links)');
  } else {
    lines.push(
      `  checked: ${links.checked}, ok: ${links.ok}, dead: ${links.dead}, blocked: ${links.blocked}, skipped: ${links.skipped}, allowlisted: ${links.allowed}`,
    );

    for (const failure of links.failures) {
      for (const occurrence of failure.occurrences) {
        lines.push(
          `  FAIL  ${occurrence.entry} · ${occurrence.field}: ${failure.url} — ${failure.detail}`,
        );
      }
    }

    for (const skipped of links.skippedLinks) {
      for (const occurrence of skipped.occurrences) {
        lines.push(
          `  SKIP  ${occurrence.entry} · ${occurrence.field}: ${skipped.url} — ${skipped.detail}`,
        );
      }
    }

    if (links.blockedHosts.length > 0) {
      lines.push(`  blocked hosts (not counted as dead): ${links.blockedHosts.join(', ')}`);
    }

    if (links.allowedHosts.length > 0) {
      lines.push(`  allowlisted hosts: ${links.allowedHosts.join(', ')}`);
    }

    lines.push(`  threshold: ${links.dead} dead, more than ${links.maxDead} fails`);
  }

  lines.push('', `Result: ${isReportPassing(report, links) ? 'PASS' : 'FAIL'}`);

  return lines.join('\n');
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

function markdownSection(lines: string[], title: string, issues: readonly ReportIssue[]): void {
  lines.push(`## ${title}`, '');

  if (issues.length === 0) {
    lines.push('None.', '');
    return;
  }

  lines.push('| Entry | Field | Problem |', '| --- | --- | --- |');

  for (const issue of issues) {
    lines.push(
      `| ${escapeCell(issue.entry)} | ${escapeCell(issue.field)} | ${escapeCell(issue.message)} |`,
    );
  }

  lines.push('');
}

function markdownLinks(lines: string[], rows: readonly LinkFailure[]): void {
  if (rows.length === 0) {
    lines.push('None.', '');
    return;
  }

  lines.push('| Entry | Field | URL | Result |', '| --- | --- | --- | --- |');

  for (const row of rows) {
    for (const occurrence of row.occurrences) {
      lines.push(
        `| ${escapeCell(occurrence.entry)} | ${escapeCell(occurrence.field)} | ${escapeCell(
          row.url,
        )} | ${escapeCell(row.detail)} |`,
      );
    }
  }

  lines.push('');
}

export function renderMarkdownReport(report: StaticReport, links?: LinkReport): string {
  const lines: string[] = [
    '# Catalog report',
    '',
    `- Generated: ${report.generatedAt}`,
    `- Catalog: \`${report.catalogPath}\``,
    `- Paid tools: ${report.paidToolCount}`,
    `- Alternatives: ${report.alternativeCount}`,
    `- Unique outbound URLs: ${report.outboundLinkCount}`,
    `- Result: **${isReportPassing(report, links) ? 'PASS' : 'FAIL'}**`,
    '',
  ];

  markdownSection(lines, 'Schema violations', report.schema);
  markdownSection(lines, 'Duplicate values', report.duplicates);
  markdownSection(lines, 'Missing provenance', report.provenance);

  const older = stalePreview(report);
  markdownSection(
    lines,
    `Staleness (verified more than ${report.staleDays} days ago): ${report.stale.length}`,
    older,
  );

  if (report.stale.length > older.length) {
    lines.push(`… and ${report.stale.length - older.length} more.`, '');
  }

  markdownSection(
    lines,
    `Coverage (fewer than ${report.minAlternatives} alternatives)`,
    report.coverage,
  );

  lines.push('## Outbound links', '');

  if (!links) {
    lines.push('Not checked. Run `npm run data:links`.', '');
  } else {
    lines.push(
      `- Checked: ${links.checked}`,
      `- Ok: ${links.ok}`,
      `- Dead: ${links.dead}`,
      `- Blocked: ${links.blocked}`,
      `- Skipped: ${links.skipped}`,
      `- Allowlisted: ${links.allowed}`,
      `- Threshold: more than ${links.maxDead} dead fails`,
      '',
      '### Dead links',
      '',
    );

    markdownLinks(lines, links.failures);

    lines.push('### Skipped links', '');
    markdownLinks(lines, links.skippedLinks);
  }

  return lines.join('\n');
}
