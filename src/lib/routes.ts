import { alternativeEntries, catalog, type CatalogEntry } from './catalog';
import type { PaidTool } from './schema';

export function findPaidTool(slug: string): PaidTool | undefined {
  return catalog.paidTools.find((tool) => tool.slug === slug);
}

export function findAlternative(slug: string): CatalogEntry | undefined {
  return alternativeEntries.find((item) => item.slug === slug);
}

export function toolStaticParams(): Array<{ slug: string }> {
  const paidSlugs = catalog.paidTools.map((tool) => tool.slug);
  const collision = alternativeEntries.find((entry) => paidSlugs.includes(entry.slug));

  if (collision) {
    throw new Error(
      `Slug "${collision.slug}" is used by both a paid tool and an alternative; /t/${collision.slug} is ambiguous`,
    );
  }

  return [...catalog.paidTools, ...alternativeEntries].map((item) => ({ slug: item.slug }));
}
