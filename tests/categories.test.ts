import { describe, expect, it } from 'vitest';
import { alternativeEntries, catalog, categorySummary } from '../src/lib/catalog';
import {
  categoryLabel,
  categoryListings,
  categoryStaticParams,
  findCategory,
  siblingCategories,
} from '../src/lib/categories';
import { CATEGORIES } from '../src/lib/schema';

const listings = categoryListings();

function sortedNames(names: readonly string[]): string[] {
  return [...names].sort((left, right) => left.localeCompare(right, 'en', { sensitivity: 'base' }));
}

describe('category listings', () => {
  it('covers exactly the categories that have paid tools', () => {
    const populated = new Set(catalog.paidTools.map((tool) => tool.category));

    expect(new Set(listings.map((listing) => listing.category))).toEqual(populated);
    expect(listings.length).toBeGreaterThan(0);
  });

  it('lists every paid tool exactly once, alphabetically', () => {
    const slugs = listings.flatMap((listing) => listing.tools.map((item) => item.tool.slug));

    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs.length).toBe(catalog.paidTools.length);

    for (const listing of listings) {
      const names = listing.tools.map((item) => item.tool.name);

      expect(names, listing.category).toEqual(sortedNames(names));
    }
  });

  it('sorts the category listings alphabetically by label', () => {
    const labels = listings.map((listing) => listing.label);

    expect(labels).toEqual(sortedNames(labels));
  });

  it('counts the alternatives that replace each paid tool', () => {
    for (const listing of listings) {
      expect(listing.toolCount, listing.category).toBe(listing.tools.length);

      for (const item of listing.tools) {
        const expected = alternativeEntries.filter((entry) =>
          entry.replaces.includes(item.tool.slug),
        ).length;

        expect(item.alternativeCount, item.tool.name).toBe(expected);
      }
    }
  });

  it('counts each free alternative once per category', () => {
    const summary = new Map(categorySummary().map((item) => [item.name, item.count]));

    for (const listing of listings) {
      expect(listing.alternativeCount, listing.category).toBe(summary.get(listing.category));
    }
  });

  it('keeps every category slug inside the closed list', () => {
    for (const listing of listings) {
      expect(CATEGORIES).toContain(listing.category);
    }
  });
});

describe('category page labels', () => {
  it('capitalises a category for display', () => {
    expect(categoryLabel('design')).toBe('Design');
    expect(categoryLabel('development')).toBe('Development');
    expect(categoryLabel('education')).toBe('Education');
  });
});

describe('category routes', () => {
  it('generates one static param per non-empty category', () => {
    const params = categoryStaticParams();
    const categories = params.map((param) => param.category);

    expect(categories).toEqual(listings.map((listing) => listing.category));
    expect(new Set(categories).size).toBe(categories.length);

    for (const category of categories) {
      expect(findCategory(category)?.toolCount ?? 0).toBeGreaterThan(0);
    }
  });

  it('never generates an empty category', () => {
    for (const { category } of categoryStaticParams()) {
      expect(
        catalog.paidTools.some((tool) => tool.category === category),
        category,
      ).toBe(true);
    }
  });

  it('finds a category by slug and rejects unknown slugs', () => {
    expect(findCategory('design')?.label).toBe('Design');
    expect(findCategory('not-a-category')).toBeUndefined();
    expect(findCategory('')).toBeUndefined();
  });

  it('offers every other category as a sibling and never itself', () => {
    for (const listing of listings) {
      const siblings = siblingCategories(listing.category);

      expect(siblings.map((sibling) => sibling.category)).not.toContain(listing.category);
      expect(siblings).toHaveLength(listings.length - 1);
    }
  });
});
