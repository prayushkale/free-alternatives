import type { Metadata, MetadataRoute } from 'next';
import { catalog, type CatalogEntry } from './catalog';
import { categoryStaticParams, type CategoryListing } from './categories';
import { toolStaticParams } from './routes';
import type { PaidTool } from './schema';
import { absoluteUrl, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from './site';

export type PageSeo = {
  title: string;
  description: string;
  path: string;
  absoluteTitle?: boolean;
};

export function paidToolSeo(paidTool: PaidTool): PageSeo {
  return {
    title: `${paidTool.name} alternatives`,
    description: `Free and open-source alternatives to ${paidTool.name} at ${paidTool.pricing.amount}, ranked by licence, project activity, traction, coverage, and cost.`,
    path: `/t/${paidTool.slug}`,
  };
}

export function alternativeSeo(entry: CatalogEntry): PageSeo {
  const replaced = entry.replacedTools.map((tool) => tool.name).join(', ');

  return {
    title: `${entry.name}: free ${replaced} alternative`,
    description: `${entry.name} is a free ${replaced} alternative under ${entry.license}. ${entry.description}`,
    path: `/t/${entry.slug}`,
  };
}

export function categorySeo(listing: CategoryListing): PageSeo {
  return {
    title: `${listing.label} alternatives`,
    description: `Browse ${listing.toolCount} paid ${listing.label.toLowerCase()} tools and the free, open-source alternatives that replace each one.`,
    path: `/c/${listing.category}`,
  };
}

export const homeSeo: PageSeo = {
  title: SITE_NAME,
  description: SITE_DESCRIPTION,
  path: '/',
  absoluteTitle: true,
};

export function metadataFor(seo: PageSeo): Metadata {
  return {
    title: seo.absoluteTitle ? { absolute: seo.title } : seo.title,
    description: seo.description,
    alternates: { canonical: seo.path },
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      title: seo.title,
      description: seo.description,
      url: seo.path,
    },
    twitter: {
      card: 'summary',
      title: seo.title,
      description: seo.description,
    },
  };
}

export function sitemapEntries(): MetadataRoute.Sitemap {
  const lastModified = new Date(`${catalog.updatedAt}T00:00:00Z`);
  const home: MetadataRoute.Sitemap = [
    {
      url: absoluteUrl('/'),
      lastModified,
      changeFrequency: 'weekly',
      priority: 1,
    },
  ];
  const tools: MetadataRoute.Sitemap = toolStaticParams().map(({ slug }) => ({
    url: absoluteUrl(`/t/${slug}`),
    lastModified,
    changeFrequency: 'weekly',
    priority: 0.8,
  }));
  const categories: MetadataRoute.Sitemap = categoryStaticParams().map(({ category }) => ({
    url: absoluteUrl(`/c/${category}`),
    lastModified,
    changeFrequency: 'weekly',
    priority: 0.6,
  }));

  return [...home, ...tools, ...categories];
}

export function robotsConfig(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
    },
    sitemap: absoluteUrl('/sitemap.xml'),
    host: SITE_URL,
  };
}
