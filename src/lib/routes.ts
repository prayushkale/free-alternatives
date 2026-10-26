import { catalog } from './catalog';
import type { Alternative } from './schema';

export function toolStaticParams(): Array<{ slug: string }> {
  return catalog.items.map((item) => ({ slug: item.slug }));
}

export function findAlternative(slug: string): Alternative | undefined {
  return catalog.items.find((item) => item.slug === slug);
}
