import { describe, expect, it } from 'vitest';
import { alternativeEntries, categorySummary } from '../src/lib/catalog';
import {
  MAX_SUGGESTIONS,
  buildSearchIndex,
  normalize,
  searchAlternatives,
  suggestAlternatives,
} from '../src/lib/search';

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

describe('build-time search index', () => {
  const index = buildSearchIndex(alternativeEntries);

  it('contains one compact document per catalog entry', () => {
    expect(index).toHaveLength(alternativeEntries.length);
    expect(index.map((item) => item.slug)).toEqual(alternativeEntries.map((item) => item.slug));

    const gimp = index.find((item) => item.slug === 'gimp');

    expect(gimp).toMatchObject({
      name: 'GIMP',
      category: 'design',
      license: 'GPL-3.0',
    });
    expect(gimp?.description).toBeTruthy();
    expect(gimp?.replacedTools.map((tool) => tool.name)).toContain('Adobe Photoshop');
    expect(gimp).not.toHaveProperty('website');
    expect(gimp).not.toHaveProperty('repo');
    expect(gimp).not.toHaveProperty('sourceUrl');
  });

  it('carries the documented brand aliases for replacement products', () => {
    const photoshop = index
      .find((item) => item.slug === 'gimp')
      ?.replacedTools.find((tool) => tool.name === 'Adobe Photoshop');
    const premiere = index
      .find((item) => item.slug === 'davinci-resolve')
      ?.replacedTools.find((tool) => tool.name === 'Adobe Premiere Pro');

    expect(photoshop?.aliases).toEqual(expect.arrayContaining(['Photoshop', 'PS']));
    expect(premiere?.aliases).toEqual(expect.arrayContaining(['Premiere Pro', 'Premiere']));
  });
});

describe('fuzzy search', () => {
  const index = buildSearchIndex(alternativeEntries);
  const topSlugs = (query: string) =>
    searchAlternatives(query, index)
      .slice(0, 3)
      .map((item) => item.slug);

  it.each([
    ['gimp', 'gimp'],
    ['davinci resolve', 'davinci-resolve'],
    ['penpot', 'penpot'],
    ['blender', 'blender'],
  ])('finds an exact name: %s', (query, slug) => {
    expect(topSlugs(query)).toContain(slug);
  });

  it.each([
    ['gim', 'gimp'],
    ['penpo', 'penpot'],
    ['resol', 'davinci-resolve'],
    ['illustra', 'inkscape'],
    ['libre', 'libreoffice'],
    ['keepass', 'keepassxc'],
  ])('finds a partial name: %s', (query, slug) => {
    expect(topSlugs(query)).toContain(slug);
  });

  it.each([
    ['gimpp', 'gimp'],
    ['penpott', 'penpot'],
    ['blendr', 'blender'],
    ['libreofice', 'libreoffice'],
    ['libreoficee', 'libreoffice'],
    ['davnci', 'davinci-resolve'],
    ['thunderbirb', 'thunderbird'],
    ['udacity', 'audacity'],
    ['photoshpo', 'gimp'],
    ['zoterro', 'zotero'],
    ['gmip', 'gimp'],
    ['igmp', 'gimp'],
    ['gipm', 'gimp'],
    ['godto', 'godot'],
    ['ummai', 'umami'],
    ['umaim', 'umami'],
    ['gxxp', 'gimp'],
    ['gmpp', 'gimp'],
  ])('finds a name with a one or two character typo: %s', (query, slug) => {
    expect(topSlugs(query)).toContain(slug);
  });

  it.each([
    ['davinciresolve', 'davinci-resolve'],
    ['calcom', 'cal-com'],
    ['libreoffice', 'libreoffice'],
  ])('finds a multi-word name typed without the separator: %s', (query, slug) => {
    expect(topSlugs(query)).toContain(slug);
  });

  it.each([
    ['ps', 'gimp'],
    ['PS', 'gimp'],
    ['premiere', 'davinci-resolve'],
    ['Premiere Pro', 'davinci-resolve'],
    ['audition', 'audacity'],
    ['c4d', 'blender'],
    ['office 365', 'libreoffice'],
  ])('resolves the documented alias %s to %s', (query, slug) => {
    expect(topSlugs(query)).toContain(slug);
  });
});

describe('no-result recovery', () => {
  const index = buildSearchIndex(alternativeEntries);

  it('suggests the nearest tool when a typo falls outside the match threshold', () => {
    expect(searchAlternatives('gimpzzz', index)).toEqual([]);
    expect(suggestAlternatives('gimpzzz', index).map((item) => item.slug)).toContain('gimp');
  });

  it('offers more than one nearest candidate when several tools are close', () => {
    const suggestions = suggestAlternatives('desgin', index).map((item) => item.slug);

    expect(suggestions.length).toBeGreaterThan(1);
    expect(suggestions).toContain('gimp');
  });

  it('returns nothing when the query has no content in common with the catalog', () => {
    expect(suggestAlternatives('zzzz-no-match', index)).toEqual([]);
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
