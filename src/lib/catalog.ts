import catalogData from '../../data/alternatives.json';
import type { Category } from './filter-values';
import { catalogSchema, type Alternative, type Catalog, type PaidTool } from './schema';

export function loadCatalog(): Catalog {
  return catalogSchema.parse(catalogData);
}

export const catalog = loadCatalog();

const paidToolsBySlug = new Map(catalog.paidTools.map((tool) => [tool.slug, tool]));

export type CatalogEntry = Alternative & {
  category: Category;
  replacedTools: PaidTool[];
};

function resolveAlternative(alternative: Alternative): CatalogEntry {
  const replacedTools = alternative.replaces.map((slug) => {
    const paidTool = paidToolsBySlug.get(slug);

    if (!paidTool) {
      throw new Error(`Unknown paid tool "${slug}" in alternative "${alternative.slug}"`);
    }

    return paidTool;
  });
  const [primary] = replacedTools;

  if (!primary) {
    throw new Error(`Alternative "${alternative.slug}" does not replace a paid tool`);
  }

  return { ...alternative, category: primary.category, replacedTools };
}

export const alternativeEntries = catalog.alternatives.map(resolveAlternative);

export function featuredAlternatives(limit = 4) {
  return alternativeEntries.filter((item) => item.featured).slice(0, limit);
}

export function sortedAlternatives() {
  return [...alternativeEntries].sort((a, b) =>
    a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }),
  );
}

export type CategorySummary = { name: string; count: number };

export function categorySummary(): CategorySummary[] {
  const counts = new Map<string, number>();

  for (const item of alternativeEntries) {
    counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
  }

  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function formatUpdatedAt(isoDate: string) {
  return new Intl.DateTimeFormat('en', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${isoDate}T00:00:00Z`));
}
