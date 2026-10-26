import { describe, expect, it } from 'vitest';
import { alternativeEntries, catalog } from '../src/lib/catalog';
import {
  activityLabel,
  rankedAlternativesFor,
  rankingInputFor,
  reportIssueUrl,
  starsLabel,
  summarizeAlternative,
} from '../src/lib/detail';
import { formatDate, formatScore } from '../src/lib/format';
import { scoreAlternative } from '../src/lib/ranking';
import type { RepositoryStats, Stats } from '../src/lib/stats';

const emptyStats: Stats = {
  schemaVersion: 1,
  fetchedAt: '2026-10-26T00:00:00Z',
  repositories: {},
};

function statsWith(slug: string, repo: RepositoryStats): Stats {
  return {
    ...emptyStats,
    repositories: { [slug]: repo },
  };
}

describe('ranked alternatives for a paid tool', () => {
  it('returns every alternative that replaces the paid tool, highest score first', () => {
    const ranked = rankedAlternativesFor('adobe-photoshop', emptyStats);

    expect(ranked.map((item) => item.entry.slug)).toEqual(['gimp', 'krita', 'photopea']);

    for (let index = 1; index < ranked.length; index += 1) {
      const previous = ranked[index - 1];
      const current = ranked[index];

      expect(previous).toBeDefined();
      expect(current).toBeDefined();
      if (!previous || !current) return;

      expect(previous.ranking.score).toBeGreaterThanOrEqual(current.ranking.score);
    }
  });

  it('carries the fields a card needs for every ranked alternative', () => {
    for (const item of rankedAlternativesFor('adobe-photoshop', emptyStats)) {
      expect(item.entry.license).toBeTruthy();
      expect(item.entry.platforms.length).toBeGreaterThan(0);
      expect(typeof item.entry.selfHostable).toBe('boolean');
      expect(item.activity).toBeTruthy();
      expect(formatDate(item.entry.verifiedAt)).toContain('2026');
      expect(item.entry.website).toMatch(/^https:\/\//);
      expect(item.entry.sourceUrl).toMatch(/^https:\/\//);
    }
  });

  it('uses repository metadata to move an active repository up the list', () => {
    const withoutMetadata = rankedAlternativesFor('adobe-photoshop', emptyStats);
    const withMetadata = rankedAlternativesFor(
      'adobe-photoshop',
      statsWith('gimp', {
        status: 'ok',
        repo: 'https://gitlab.gnome.org/GNOME/gimp',
        stars: 5_000,
        license: 'GPL-3.0',
        pushedAt: '2026-10-25T00:00:00Z',
        archived: false,
        latestRelease: { tag: '3.0.0', publishedAt: '2026-10-20T00:00:00Z' },
      }),
    );

    expect(withoutMetadata[0]?.ranking.score).toBeLessThan(
      withMetadata.find((item) => item.entry.slug === 'gimp')?.ranking.score ?? 0,
    );
    expect(withMetadata[0]?.entry.slug).toBe('gimp');
    expect(withMetadata[0]?.activity).toBe('Last release October 20, 2026');
    expect(withMetadata[0]?.stars).toBe('5,000');
  });
});

describe('catalog coverage', () => {
  it('returns a live coverage factor for every alternative', () => {
    const inputs = alternativeEntries.map((entry) => rankingInputFor(entry));

    expect(inputs.length).toBe(122);

    for (const input of inputs) {
      const coverage = scoreAlternative(input).breakdown.find((item) => item.factor === 'coverage');

      expect(coverage?.available, input.slug).toBe(true);
      expect(coverage?.ratio, input.slug).toBeGreaterThan(0);
      expect(coverage?.ratio, input.slug).toBeLessThanOrEqual(1);
    }
  });
});

describe('alternative summaries', () => {
  const gimp = catalog.alternatives.find((item) => item.slug === 'gimp');

  it('reports missing repository data instead of inventing activity', () => {
    expect(gimp).toBeDefined();
    if (!gimp) return;

    const summary = summarizeAlternative(
      { ...gimp, category: 'design', replacedTools: [] },
      emptyStats,
    );

    expect(summary.activity).toBe('Not available');
    expect(summary.stars).toBeUndefined();
  });

  it('builds a report-issue link from a GitHub repository', () => {
    expect(reportIssueUrl('https://github.com/penpot/penpot')).toBe(
      'https://github.com/penpot/penpot/issues/new',
    );
  });

  it('builds a report-issue link from a GitLab repository', () => {
    expect(reportIssueUrl('https://gitlab.gnome.org/GNOME/gimp')).toBe(
      'https://gitlab.gnome.org/GNOME/gimp/-/issues/new',
    );
  });

  it('omits the report link for unknown hosts and missing repositories', () => {
    expect(reportIssueUrl(undefined)).toBeUndefined();
    expect(reportIssueUrl('https://git.libreoffice.org/core')).toBeUndefined();
  });
});

describe('activity and score formatting', () => {
  it('describes a release, a commit, and no data', () => {
    expect(activityLabel(undefined)).toBe('Not available');
    expect(
      activityLabel({
        status: 'ok',
        repo: 'https://github.com/a/b',
        stars: 10,
        license: 'MIT',
        pushedAt: '2026-10-25T10:00:00Z',
        archived: false,
        latestRelease: null,
      }),
    ).toBe('Last commit October 25, 2026');
    expect(
      activityLabel({
        status: 'ok',
        repo: 'https://github.com/a/b',
        stars: 10,
        license: 'MIT',
        pushedAt: null,
        archived: true,
        latestRelease: null,
      }),
    ).toBe('No release or commit recorded (archived)');
    expect(
      activityLabel({ status: 'skipped', repo: 'https://gitlab.com/a/b', reason: 'not-github' }),
    ).toBe('Not available');
  });

  it('formats dates and scores for display', () => {
    expect(formatDate('2026-10-24')).toBe('October 24, 2026');
    expect(formatDate('2026-10-24T18:42:00Z')).toBe('October 24, 2026');
    expect(formatScore(78.5714)).toBe('78.6');
    expect(formatScore(100)).toBe('100');
  });

  it('formats a star count', () => {
    expect(
      starsLabel({
        status: 'ok',
        repo: 'https://github.com/a/b',
        stars: 84_210,
        license: 'MIT',
        pushedAt: null,
        archived: false,
        latestRelease: null,
      }),
    ).toBe('84,210');
    expect(starsLabel(undefined)).toBeUndefined();
  });
});
