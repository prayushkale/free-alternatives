import { alternativeEntries, catalog } from './catalog';
import { CATEGORIES, type Category, type PaidTool } from './schema';

export type CategoryTool = {
  tool: PaidTool;
  alternativeCount: number;
};

export type CategoryListing = {
  category: Category;
  label: string;
  toolCount: number;
  alternativeCount: number;
  tools: CategoryTool[];
};

const alternativeCountByPaidTool = new Map<string, number>();
const alternativeCountByCategory = new Map<Category, number>();

for (const entry of alternativeEntries) {
  alternativeCountByCategory.set(
    entry.category,
    (alternativeCountByCategory.get(entry.category) ?? 0) + 1,
  );

  for (const slug of entry.replaces) {
    alternativeCountByPaidTool.set(slug, (alternativeCountByPaidTool.get(slug) ?? 0) + 1);
  }
}

function compareByName(left: { name: string }, right: { name: string }): number {
  return left.name.localeCompare(right.name, 'en', { sensitivity: 'base' });
}

export function categoryLabel(category: Category): string {
  return category.charAt(0).toUpperCase() + category.slice(1);
}

const listings: CategoryListing[] = CATEGORIES.flatMap((category) => {
  const tools = catalog.paidTools
    .filter((tool) => tool.category === category)
    .sort(compareByName)
    .map((tool) => ({
      tool,
      alternativeCount: alternativeCountByPaidTool.get(tool.slug) ?? 0,
    }));

  if (tools.length === 0) {
    return [];
  }

  return [
    {
      category,
      label: categoryLabel(category),
      toolCount: tools.length,
      alternativeCount: alternativeCountByCategory.get(category) ?? 0,
      tools,
    },
  ];
}).sort((left, right) => compareByName({ name: left.label }, { name: right.label }));

export function categoryListings(): readonly CategoryListing[] {
  return listings;
}

export function categoryStaticParams(): Array<{ category: string }> {
  return listings.map((listing) => ({ category: listing.category }));
}

export function findCategory(slug: string): CategoryListing | undefined {
  return listings.find((listing) => listing.category === slug);
}

export function siblingCategories(category: Category): readonly CategoryListing[] {
  return listings.filter((listing) => listing.category !== category);
}
