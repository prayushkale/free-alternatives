import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const siteUrl = 'https://freealternatives.prayush.dev';

type JsonLdNode = Record<string, unknown>;

async function metaContent(page: Page, selector: string): Promise<string | null> {
  return page.locator(selector).getAttribute('content');
}

async function jsonLdNodes(page: Page): Promise<JsonLdNode[]> {
  const contents = await page.locator('script[type="application/ld+json"]').allTextContents();

  return contents.map((content) => JSON.parse(content) as JsonLdNode);
}

test('a paid tool page emits unique SEO metadata and a valid ItemList', async ({ page }) => {
  await page.goto('/t/adobe-photoshop');

  await expect(page).toHaveTitle('Adobe Photoshop alternatives — Free Alternatives');
  expect(await page.locator('link[rel="canonical"]').getAttribute('href')).toBe(
    `${siteUrl}/t/adobe-photoshop`,
  );
  expect(await metaContent(page, 'meta[name="description"]')).toContain(
    'Free and open-source alternatives to Adobe Photoshop',
  );
  expect(await metaContent(page, 'meta[property="og:title"]')).toBe('Adobe Photoshop alternatives');
  expect(await metaContent(page, 'meta[property="og:description"]')).toContain('Adobe Photoshop');
  expect(await metaContent(page, 'meta[property="og:url"]')).toBe(`${siteUrl}/t/adobe-photoshop`);
  expect(await metaContent(page, 'meta[property="og:site_name"]')).toBe('Free Alternatives');
  expect(await metaContent(page, 'meta[name="twitter:card"]')).toBe('summary');
  expect(await metaContent(page, 'meta[name="twitter:title"]')).toBe(
    'Adobe Photoshop alternatives',
  );
  expect(await metaContent(page, 'meta[name="twitter:description"]')).toContain('Adobe Photoshop');

  const nodes = await jsonLdNodes(page);
  const itemList = nodes.find((node) => node['@type'] === 'ItemList');

  expect(itemList).toBeDefined();
  expect(itemList).toMatchObject({
    '@context': 'https://schema.org',
    name: 'Adobe Photoshop alternatives',
  });

  const elements = itemList?.itemListElement as JsonLdNode[];

  expect(elements.length).toBeGreaterThan(0);
  expect(itemList?.numberOfItems).toBe(elements.length);
  expect(elements[0]).toMatchObject({ '@type': 'ListItem', position: 1 });
  expect(String(elements[0]?.url)).toMatch(new RegExp(`^${siteUrl}/t/`));
});

test('an alternative page emits SoftwareApplication JSON-LD', async ({ page }) => {
  await page.goto('/t/gimp');

  expect(await page.locator('link[rel="canonical"]').getAttribute('href')).toBe(
    `${siteUrl}/t/gimp`,
  );
  expect(await metaContent(page, 'meta[property="og:title"]')).toBe(
    'GIMP: free Adobe Photoshop alternative',
  );

  const nodes = await jsonLdNodes(page);
  const application = nodes.find((node) => node['@type'] === 'SoftwareApplication');

  expect(application).toMatchObject({
    '@context': 'https://schema.org',
    name: 'GIMP',
    url: `${siteUrl}/t/gimp`,
    applicationCategory: 'DesignApplication',
    license: 'GPL-3.0',
    isAccessibleForFree: true,
  });
  expect(String(application?.operatingSystem)).toContain('Linux');
  expect(application?.offers).toMatchObject({
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  });
});

test('a category page emits a canonical URL and a paid-tool ItemList', async ({ page }) => {
  await page.goto('/c/design');

  expect(await page.locator('link[rel="canonical"]').getAttribute('href')).toBe(
    `${siteUrl}/c/design`,
  );

  const nodes = await jsonLdNodes(page);

  expect(nodes.find((node) => node['@type'] === 'ItemList')).toMatchObject({
    '@context': 'https://schema.org',
    name: 'Design paid tools',
  });
});

test('sitemap.xml is valid XML listing tool and category URLs', async ({ page, request }) => {
  const response = await request.get('/sitemap.xml');

  expect(response.status()).toBe(200);

  const parsed = await page.evaluate(
    (source) => {
      const doc = new DOMParser().parseFromString(source, 'application/xml');

      return {
        parserError: doc.querySelector('parsererror')?.textContent ?? null,
        root: doc.documentElement.nodeName,
        urls: Array.from(doc.getElementsByTagName('loc'), (node) => node.textContent ?? ''),
      };
    },
    await response.text(),
  );

  expect(parsed.parserError).toBeNull();
  expect(parsed.root).toBe('urlset');
  expect(parsed.urls).toContain(`${siteUrl}/`);
  expect(parsed.urls).toContain(`${siteUrl}/t/adobe-photoshop`);
  expect(parsed.urls).toContain(`${siteUrl}/t/gimp`);
  expect(parsed.urls).toContain(`${siteUrl}/c/design`);
  expect(new Set(parsed.urls).size).toBe(parsed.urls.length);
  expect(parsed.urls.length).toBeGreaterThan(100);
});

test('robots.txt points crawlers at the production sitemap', async ({ request }) => {
  const response = await request.get('/robots.txt');

  expect(response.status()).toBe(200);

  const text = await response.text();

  expect(text).toContain('User-Agent: *');
  expect(text).toContain('Allow: /');
  expect(text).toContain(`Sitemap: ${siteUrl}/sitemap.xml`);
});
