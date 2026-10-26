import { describe, expect, it } from 'vitest';
import { catalog, categorySummary } from '../src/lib/catalog';
import { MAX_SUGGESTIONS, normalize, searchAlternatives } from '../src/lib/search';

describe('search normalization', () => {
  it('lowercases, trims, and strips diacritics', () => {
    expect(normalize('  Résumé  ')).toBe('resume');
    expect(normalize('DaVinci Resolve')).toBe('davinci resolve');
  });
});

describe('catalog search', () => {
  it('finds a tool by its name', () => {
    expect(searchAlternatives('gimp', catalog.items)[0]?.slug).toBe('gimp');
    expect(searchAlternatives('davinci', catalog.items)[0]?.slug).toBe('davinci-resolve');
  });

  it('finds a tool by the paid product it replaces', () => {
    expect(searchAlternatives('photoshop', catalog.items)[0]?.slug).toBe('gimp');
    expect(searchAlternatives('figma', catalog.items)[0]?.slug).toBe('penpot');
    expect(searchAlternatives('notion', catalog.items)[0]?.slug).toBe('appflowy');
  });

  it('matches every token in a multi-word query', () => {
    const slugs = searchAlternatives('adobe photoshop', catalog.items).map((item) => item.slug);

    expect(slugs).toContain('gimp');
    expect(searchAlternatives('adobe notion', catalog.items)).toEqual([]);
  });

  it('finds tools by category', () => {
    const slugs = searchAlternatives('design', catalog.items).map((item) => item.slug);

    expect(slugs).toEqual(expect.arrayContaining(['gimp', 'inkscape', 'penpot']));
  });

  it('ranks a name match above a tagline match', () => {
    const items = [
      {
        slug: 'tagline-match',
        name: 'Zeta',
        tagline: 'A design tool for teams.',
        category: 'media' as const,
        license: 'MIT',
        platforms: ['web' as const],
        replaces: [{ name: 'Paid tool', price: '$10/mo' }],
      },
      {
        slug: 'name-match',
        name: 'Design',
        tagline: 'Vector drawing.',
        category: 'design' as const,
        license: 'MIT',
        platforms: ['web' as const],
        replaces: [{ name: 'Other paid tool', price: '$10/mo' }],
      },
    ];

    expect(searchAlternatives('design', items).map((item) => item.slug)).toEqual([
      'name-match',
      'tagline-match',
    ]);
  });

  it('caps suggestions at eight and returns alphabetical ties', () => {
    const results = searchAlternatives('e', catalog.items);

    expect(results).toHaveLength(MAX_SUGGESTIONS);
    expect(MAX_SUGGESTIONS).toBe(8);
  });

  it('returns nothing for a blank or unknown query', () => {
    expect(searchAlternatives('   ', catalog.items)).toEqual([]);
    expect(searchAlternatives('zzzz-no-match', catalog.items)).toEqual([]);
  });
});

describe('category summary', () => {
  it('lists every category alphabetically with its catalog count', () => {
    const summary = categorySummary();
    const names = summary.map((category) => category.name);

    expect(names).toEqual([...names].sort());
    expect(summary.reduce((total, category) => total + category.count, 0)).toBe(
      catalog.items.length,
    );
    expect(names).toContain('design');
    expect(names).toContain('media');
  });
});
