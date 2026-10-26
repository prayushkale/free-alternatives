import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import JsonLd from '@/components/JsonLd';
import {
  categoryStaticParams,
  findCategory,
  siblingCategories,
  type CategoryListing,
} from '@/lib/categories';
import { categorySeo, metadataFor } from '@/lib/seo';
import { itemListSchema } from '@/lib/structured-data';
import styles from './page.module.css';

export const dynamicParams = false;

type CategoryPageProps = {
  params: Promise<{ category: string }>;
};

export function generateStaticParams() {
  return categoryStaticParams();
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { category } = await params;
  const listing = findCategory(category);

  if (!listing) {
    return { title: 'Category not found', robots: { index: false, follow: false } };
  }

  return metadataFor(categorySeo(listing));
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { category } = await params;
  const listing = findCategory(category);

  if (!listing) {
    notFound();
  }

  return <CategoryDetail listing={listing} />;
}

function CategoryDetail({ listing }: { listing: CategoryListing }) {
  const siblings = siblingCategories(listing.category);

  return (
    <article className={styles.page}>
      <JsonLd
        data={itemListSchema(
          `${listing.label} paid tools`,
          listing.tools.map((item) => ({ name: item.tool.name, path: `/t/${item.tool.slug}` })),
        )}
      />
      <div className="shell">
        <Link className={styles.back} href="/#catalog">
          Back to the index
        </Link>

        <header className={styles.header}>
          <p className="kicker">Category · browse</p>
          <h1 className={styles.title}>{listing.label}</h1>
          <p className={styles.summary}>
            Paid {listing.label.toLowerCase()} products in the index, with the free tools that
            replace each one.
          </p>

          <dl className={styles.meta}>
            <div>
              <dt>Paid tools</dt>
              <dd>{listing.toolCount}</dd>
            </div>
            <div>
              <dt>Free alternatives</dt>
              <dd>{listing.alternativeCount}</dd>
            </div>
          </dl>
        </header>

        <section className={styles.section} aria-labelledby="tools-title">
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle} id="tools-title">
              Paid tools
            </h2>
            <p className={styles.sectionNote}>
              Alphabetical. Open a tool for its ranked free alternatives.
            </p>
          </div>

          <ul className={styles.tools} role="list">
            {listing.tools.map((item) => (
              <li className={styles.tool} key={item.tool.slug} data-category-tool>
                <div>
                  <h3 className={styles.toolName}>
                    <Link href={`/t/${item.tool.slug}`}>{item.tool.name}</Link>
                  </h3>
                  <p className={styles.toolVendor}>{item.tool.vendor}</p>
                </div>
                <p className={styles.toolPrice}>
                  <span className="price">{item.tool.pricing.amount}</span>
                </p>
                <p className={styles.toolCount}>
                  {item.alternativeCount}{' '}
                  {item.alternativeCount === 1 ? 'alternative' : 'alternatives'}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <nav className={styles.section} aria-labelledby="siblings-title">
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle} id="siblings-title">
              Other categories
            </h2>
            <p className={styles.sectionNote}>Browse the rest of the index.</p>
          </div>

          <ul className={styles.siblings} role="list">
            {siblings.map((sibling) => (
              <li key={sibling.category}>
                <Link href={`/c/${sibling.category}`}>
                  <span>{sibling.label}</span>
                  <span className={styles.siblingCount}>
                    {sibling.toolCount} paid {sibling.toolCount === 1 ? 'tool' : 'tools'}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </article>
  );
}
