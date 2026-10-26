import { describe, expect, it } from 'vitest';
import { alternativeEntries, catalog } from '../src/lib/catalog';
import { categoryListings } from '../src/lib/categories';
import {
  alternativeSeo,
  categorySeo,
  homeSeo,
  metadataFor,
  paidToolSeo,
  robotsConfig,
  sitemapEntries,
} from '../src/lib/seo';
import { SITE_NAME, SITE_URL } from '../src/lib/site';
import {
  itemListSchema,
  serializeJsonLd,
  softwareApplicationSchema,
} from '../src/lib/structured-data';

type OpenGraphTags = {
  title?: unknown;
  description?: unknown;
  url?: unknown;
  siteName?: unknown;
};

type TwitterTags = {
  card?: unknown;
  title?: unknown;
  description?: unknown;
};

describe('tool page metadata', () => {
  const pages = [...catalog.paidTools.map(paidToolSeo), ...alternativeEntries.map(alternativeSeo)];

  it('gives every tool page a unique title, description, and canonical path', () => {
    expect(pages).toHaveLength(catalog.paidTools.length + alternativeEntries.length);
    expect(new Set(pages.map((page) => page.title)).size).toBe(pages.length);
    expect(new Set(pages.map((page) => page.description)).size).toBe(pages.length);
    expect(new Set(pages.map((page) => page.path)).size).toBe(pages.length);

    for (const page of pages) {
      expect(page.title.length).toBeGreaterThan(0);
      expect(page.description.length).toBeGreaterThan(0);
      expect(page.path).toMatch(/^\/t\/[a-z0-9-]+$/);
    }
  });

  it('composes canonical, OpenGraph, and Twitter tags from one page description', () => {
    const seo = paidToolSeo(catalog.paidTools[0]!);
    const metadata = metadataFor(seo);
    const openGraph = metadata.openGraph as OpenGraphTags;
    const twitter = metadata.twitter as TwitterTags;

    expect(metadata.title).toBe(seo.title);
    expect(metadata.description).toBe(seo.description);
    expect(metadata.alternates?.canonical).toBe(seo.path);
    expect(openGraph).toMatchObject({
      title: seo.title,
      description: seo.description,
      url: seo.path,
      siteName: SITE_NAME,
    });
    expect(twitter).toMatchObject({
      card: 'summary',
      title: seo.title,
      description: seo.description,
    });
  });

  it('keeps the home title absolute so the layout template does not repeat the site name', () => {
    const metadata = metadataFor(homeSeo);

    expect(homeSeo.title).toBe(SITE_NAME);
    expect(metadata.title).toEqual({ absolute: SITE_NAME });
    expect(metadata.alternates?.canonical).toBe('/');
  });
});

describe('category page metadata', () => {
  it('gives every category page a unique title, description, and canonical path', () => {
    const pages = categoryListings().map(categorySeo);

    expect(new Set(pages.map((page) => page.title)).size).toBe(pages.length);
    expect(new Set(pages.map((page) => page.description)).size).toBe(pages.length);
    expect(new Set(pages.map((page) => page.path)).size).toBe(pages.length);

    for (const page of pages) {
      expect(page.path).toMatch(/^\/c\/[a-z0-9-]+$/);
    }
  });
});

describe('sitemap', () => {
  it('lists the home page, every tool page, and every category page once', () => {
    const entries = sitemapEntries();
    const urls = entries.map((entry) => entry.url);
    const categories = categoryListings();

    expect(urls).toHaveLength(
      1 + catalog.paidTools.length + alternativeEntries.length + categories.length,
    );
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls[0]).toBe(`${SITE_URL}/`);

    for (const tool of catalog.paidTools) {
      expect(urls).toContain(`${SITE_URL}/t/${tool.slug}`);
    }

    for (const alternative of alternativeEntries) {
      expect(urls).toContain(`${SITE_URL}/t/${alternative.slug}`);
    }

    for (const listing of categories) {
      expect(urls).toContain(`${SITE_URL}/c/${listing.category}`);
    }

    for (const url of urls) {
      expect(url.startsWith(`${SITE_URL}/`)).toBe(true);
    }

    for (const entry of entries) {
      expect(entry.lastModified).toEqual(new Date(`${catalog.updatedAt}T00:00:00Z`));
      expect(entry.priority).toBeGreaterThan(0);
    }
  });
});

describe('robots', () => {
  it('allows crawling and points at the production sitemap', () => {
    const robots = robotsConfig();

    expect(robots.rules).toMatchObject({ userAgent: '*', allow: '/' });
    expect(robots.sitemap).toBe(`${SITE_URL}/sitemap.xml`);
    expect(robots.host).toBe(SITE_URL);
  });
});

describe('JSON-LD', () => {
  it('describes an alternative as a free SoftwareApplication', () => {
    const entry = alternativeEntries.find((item) => item.slug === 'gimp');

    expect(entry).toBeDefined();
    if (!entry) return;

    const schema = softwareApplicationSchema(entry);

    expect(schema).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: 'GIMP',
      description: entry.description,
      url: `${SITE_URL}/t/gimp`,
      applicationCategory: 'DesignApplication',
      license: 'GPL-3.0',
    });
    expect(schema.operatingSystem).toContain('Linux');
    expect(schema.offers).toMatchObject({
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    });
    expect(schema.sameAs).toContain(entry.website);
    expect(schema.sameAs).toContain(entry.repo);
  });

  it('numbers ItemList entries from one and links absolute URLs', () => {
    const schema = itemListSchema('Design paid tools', [
      { name: 'Adobe Photoshop', path: '/t/adobe-photoshop' },
      { name: 'Figma', path: '/t/figma' },
    ]);

    expect(schema).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: 'Design paid tools',
      numberOfItems: 2,
    });
    expect(schema.itemListElement).toEqual([
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Adobe Photoshop',
        url: `${SITE_URL}/t/adobe-photoshop`,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Figma',
        url: `${SITE_URL}/t/figma`,
      },
    ]);
  });

  it('escapes HTML so a catalog value cannot close the script element', () => {
    const serialized = serializeJsonLd({ name: '</script><script>alert(1)</script>' });

    expect(serialized).not.toContain('</script>');
    expect(serialized).toContain('\\u003c/script');
    expect(JSON.parse(serialized)).toEqual({ name: '</script><script>alert(1)</script>' });
  });
});
