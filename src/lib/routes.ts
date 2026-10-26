import { alternativeEntries, type CatalogEntry } from './catalog';

export function toolStaticParams(): Array<{ slug: string }> {
  return alternativeEntries.map((item) => ({ slug: item.slug }));
}

export function findAlternative(slug: string): CatalogEntry | undefined {
  return alternativeEntries.find((item) => item.slug === slug);
}
