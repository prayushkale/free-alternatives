import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { statsSchema } from '../src/lib/stats.ts';

type RawStats = {
  schemaVersion: number;
  fetchedAt: string;
  repositories: Record<string, Record<string, unknown>>;
};

const validStats: RawStats = {
  schemaVersion: 1,
  fetchedAt: '2026-10-26T06:00:00.000Z',
  repositories: {
    penpot: {
      status: 'ok',
      repo: 'https://github.com/penpot/penpot',
      stars: 41_930,
      license: 'MPL-2.0',
      pushedAt: '2026-10-25T20:11:00Z',
      archived: false,
      latestRelease: { tag: '2.10.0', publishedAt: '2026-09-30T08:30:00Z' },
    },
    gimp: {
      status: 'skipped',
      repo: 'https://gitlab.gnome.org/GNOME/gimp',
      reason: 'not-github',
    },
    'missing-repo': {
      status: 'error',
      repo: 'https://github.com/acme/missing',
      reason: 'not-found',
    },
  },
};

function cloneStats(): RawStats {
  return structuredClone(validStats);
}

function repository(stats: RawStats, slug: string): Record<string, unknown> {
  const value = stats.repositories[slug];

  if (!value) {
    throw new Error(`Fixture has no "${slug}" repository`);
  }

  return value;
}

describe('stats schema', () => {
  it('accepts a valid generated stats file', () => {
    expect(statsSchema.safeParse(validStats).success).toBe(true);
  });

  it('rejects a negative star count', () => {
    const stats = cloneStats();
    repository(stats, 'penpot').stars = -1;

    expect(statsSchema.safeParse(stats).success).toBe(false);
  });

  it('rejects an ok entry without a latest release field', () => {
    const stats = cloneStats();
    Reflect.deleteProperty(repository(stats, 'penpot'), 'latestRelease');

    expect(statsSchema.safeParse(stats).success).toBe(false);
  });

  it('rejects an unknown status', () => {
    const stats = cloneStats();
    repository(stats, 'penpot').status = 'pending';

    expect(statsSchema.safeParse(stats).success).toBe(false);
  });

  it('rejects an unknown skip reason', () => {
    const stats = cloneStats();
    repository(stats, 'gimp').reason = 'because';

    expect(statsSchema.safeParse(stats).success).toBe(false);
  });

  it('rejects an unknown field so a typo cannot pass silently', () => {
    const stats = cloneStats();
    repository(stats, 'penpot').downloads = 10;

    expect(statsSchema.safeParse(stats).success).toBe(false);
  });

  it('rejects a date that is not an ISO timestamp', () => {
    const stats = cloneStats();
    stats.fetchedAt = '2026-10-26';

    expect(statsSchema.safeParse(stats).success).toBe(false);
  });

  it('validates the committed stats file when it exists', () => {
    const statsPath = fileURLToPath(new URL('../data/stats.json', import.meta.url));

    if (!existsSync(statsPath)) {
      return;
    }

    const parsed = statsSchema.safeParse(JSON.parse(readFileSync(statsPath, 'utf8')));

    if (!parsed.success) {
      throw new Error(`Invalid stats data:\n${JSON.stringify(parsed.error.issues, null, 2)}`);
    }

    expect(parsed.success).toBe(true);
  });
});
