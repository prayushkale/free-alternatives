import catalogData from '../../data/alternatives.json';
import { catalogSchema, type Catalog } from './schema';

export function loadCatalog(): Catalog {
  return catalogSchema.parse(catalogData);
}

export const catalog = loadCatalog();

export function featuredAlternatives(limit = 4) {
  return catalog.items.filter((item) => item.featured).slice(0, limit);
}

export function sortedAlternatives() {
  return [...catalog.items].sort((a, b) =>
    a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }),
  );
}

export function formatUpdatedAt(isoDate: string) {
  return new Intl.DateTimeFormat('en', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${isoDate}T00:00:00Z`));
}
