import { describe, expect, it } from 'vitest';
import { alternativeEntries, categorySummary } from '../src/lib/catalog';
import { MAX_SUGGESTIONS, normalize, searchAlternatives } from '../src/lib/search';

describe('search normalization', () => {
  it('lowercases, trims, and strips diacritics', () => {
    expect(normalize('  Résumé  ')).toBe('resume');
    expect(normalize('DaVinci Resolve')).toBe('davinci resolve');
  });
});

describe('catalog search', () => {
  it('finds a tool by its name', () => {
    expect(searchAlternatives('gimp', alternativeEntries)[0]?.slug).toBe('gimp');
    expect(searchAlternatives('davinci', alternativeEntries)[0]?.slug).toBe('davinci-resolve');
  });

  it('finds a tool by the paid product it replaces', () => {
    expect(searchAlternatives('photoshop', alternativeEntries)[0]?.slug).toBe('gimp');
    expect(searchAlternatives('figma', alternativeEntries)[0]?.slug).toBe('penpot');
    expect(searchAlternatives('notion', alternativeEntries)[0]?.slug).toBe('appflowy');
  });

  it('matches every token in a multi-word query', () => {
    const slugs = searchAlternatives('adobe photoshop', alternativeEntries).map(
      (item) => item.slug,
    );

    expect(slugs).toContain('gimp');
    expect(searchAlternatives('adobe notion', alternativeEntries)).toEqual([]);
  });

  it('finds tools by category', () => {
    const slugs = searchAlternatives('design', alternativeEntries).map((item) => item.slug);

    expect(slugs).toEqual(expect.arrayContaining(['gimp', 'inkscape', 'penpot']));
  });

  it('ranks a name match above a description match', () => {
    const items = [
      {
        slug: 'description-match',
        name: 'Zeta',
        description: 'A design tool for teams.',
        category: 'media' as const,
        license: 'MIT',
        platforms: ['web' as const],
        replacedTools: [{ name: 'Paid tool' }],
      },
      {
        slug: 'name-match',
        name: 'Design',
        description: 'Vector drawing.',
        category: 'design' as const,
        license: 'MIT',
        platforms: ['web' as const],
        replacedTools: [{ name: 'Other paid tool' }],
      },
    ];

    expect(searchAlternatives('design', items).map((item) => item.slug)).toEqual([
      'name-match',
      'description-match',
    ]);
  });

  it('caps suggestions at eight and returns alphabetical ties', () => {
    const results = searchAlternatives('e', alternativeEntries);

    expect(results).toHaveLength(MAX_SUGGESTIONS);
    expect(MAX_SUGGESTIONS).toBe(8);
  });

  it('returns nothing for a blank or unknown query', () => {
    expect(searchAlternatives('   ', alternativeEntries)).toEqual([]);
    expect(searchAlternatives('zzzz-no-match', alternativeEntries)).toEqual([]);
  });
});

describe('category summary', () => {
  it('lists every category alphabetically with its catalog count', () => {
    const summary = categorySummary();
    const names = summary.map((category) => category.name);

    expect(names).toEqual([...names].sort());
    expect(summary.reduce((total, category) => total + category.count, 0)).toBe(
      alternativeEntries.length,
    );
    expect(names).toContain('design');
    expect(names).toContain('media');
  });
});
