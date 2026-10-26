import type { CatalogEntry } from './catalog';
import type { Category, Platform } from './filter-values';
import { absoluteUrl } from './site';

export type JsonLdNode = Record<string, unknown>;

const applicationCategoryByCategory: Record<Category, string> = {
  design: 'DesignApplication',
  media: 'MultimediaApplication',
  office: 'BusinessApplication',
  productivity: 'BusinessApplication',
  security: 'SecurityApplication',
  storage: 'UtilitiesApplication',
  analytics: 'BusinessApplication',
  automation: 'UtilitiesApplication',
  development: 'DeveloperApplication',
  engineering: 'DeveloperApplication',
  communication: 'CommunicationApplication',
  education: 'EducationalApplication',
};

const operatingSystemByPlatform: Record<Platform, string> = {
  web: 'Web',
  macos: 'macOS',
  windows: 'Windows',
  linux: 'Linux',
  ios: 'iOS',
  android: 'Android',
  'self-hosted': 'Self-hosted Linux',
};

export function softwareApplicationSchema(entry: CatalogEntry): JsonLdNode {
  const sameAs = [entry.website, entry.repo].filter((url): url is string => Boolean(url));

  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: entry.name,
    description: entry.description,
    url: absoluteUrl(`/t/${entry.slug}`),
    applicationCategory: applicationCategoryByCategory[entry.category],
    operatingSystem: entry.platforms
      .map((platform) => operatingSystemByPlatform[platform])
      .join(', '),
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
      availability: 'https://schema.org/InStock',
    },
    license: entry.license,
    isAccessibleForFree: true,
    sameAs,
  };
}

export function itemListSchema(
  name: string,
  items: Array<{ name: string; path: string }>,
): JsonLdNode {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name,
    numberOfItems: items.length,
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      url: absoluteUrl(item.path),
    })),
  };
}

export function serializeJsonLd(data: JsonLdNode | JsonLdNode[]): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
