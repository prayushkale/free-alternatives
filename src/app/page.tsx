import type { Metadata } from 'next';
import Link from 'next/link';
import SearchCombobox from '@/components/SearchCombobox';
import {
  alternativeEntries,
  catalog,
  categorySummary,
  featuredAlternatives,
  formatUpdatedAt,
  sortedAlternatives,
} from '@/lib/catalog';
import { categoryListings } from '@/lib/categories';
import { buildSearchIndex } from '@/lib/search';
import { homeSeo, metadataFor } from '@/lib/seo';
import styles from './page.module.css';

export const metadata: Metadata = metadataFor(homeSeo);

const searchIndex = buildSearchIndex(alternativeEntries);

export default function HomePage() {
  const featured = featuredAlternatives(4);
  const tools = sortedAlternatives();
  const categories = categorySummary();
  const browseCategories = categoryListings();
  const updated = formatUpdatedAt(catalog.updatedAt);
  const popularTools = featured.map((item) => ({
    slug: item.slug,
    name: item.name,
    replaces: item.replacedTools[0]?.name ?? '',
  }));
  const popularSearches = [
    ...new Set(
      featured
        .map((item) => item.replacedTools[0]?.name)
        .filter((name): name is string => Boolean(name)),
    ),
  ];

  return (
    <>
      <section className={styles.hero}>
        <div className={`shell ${styles.heroInner}`}>
          <p className="kicker">A public index of software you can stop renting</p>
          <h1 className={styles.heroTitle}>
            Find free, open-source alternatives to paid software.
          </h1>
          <p className={styles.heroLede}>
            Search by the tool you want or the paid product you are leaving behind. Every entry is
            reviewed by hand, with no trials, seats, or card required.
          </p>

          <SearchCombobox
            items={searchIndex}
            popularSearches={popularSearches}
            popularTools={popularTools}
            categories={categories}
          />

          <p className={styles.heroNote}>
            {alternativeEntries.length} tools, reviewed by hand. No accounts, no tracking, no
            affiliate links.
          </p>
        </div>
      </section>

      <div className={styles.ledgerSection}>
        <div className={`shell ${styles.ledgerWrap}`}>
          <section className={styles.ledgerPanel} aria-labelledby="ledger-title">
            <div className={styles.ledgerPanelHead}>
              <h2 className={styles.ledgerPanelTitle} id="ledger-title">
                Cross-reference
              </h2>
              <span className={styles.ledgerPanelStamp}>USD list price</span>
            </div>
            <table className={styles.ledger}>
              <caption className="visually-hidden">
                Paid products and the free tools that replace them
              </caption>
              <thead>
                <tr>
                  <th scope="col">Renting</th>
                  <th scope="col">Free replacement</th>
                </tr>
              </thead>
              <tbody>
                {featured.map((item) => {
                  const paid = item.replacedTools[0];
                  if (!paid) return null;

                  return (
                    <tr key={item.slug}>
                      <td className={styles.ledgerPaid}>
                        <span className="strike">{paid.name}</span>
                        <span className="price">{paid.pricing.amount}</span>
                      </td>
                      <td className={styles.ledgerFree}>
                        <a href={item.website}>{item.name}</a>
                        <span className={styles.ledgerLicense}>{item.license}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className={styles.ledgerFoot}>
              List prices for one seat, checked {updated}. The index keeps the paid name visible so
              you know what is being replaced.
            </p>
          </section>
        </div>
      </div>

      <section className={styles.section} id="categories" aria-labelledby="categories-title">
        <div className="shell">
          <header className={styles.sectionHead}>
            <div>
              <p className="kicker">Browse</p>
              <h2 className={styles.sectionHeadTitle} id="categories-title">
                Explore by category.
              </h2>
            </div>
            <p className={styles.sectionHeadMeta}>
              {browseCategories.length} categories / {alternativeEntries.length} tools
            </p>
          </header>

          <ul className={styles.categoryGrid} role="list">
            {browseCategories.map((category) => (
              <li key={category.category}>
                <Link className={styles.categoryLink} href={`/c/${category.category}`}>
                  <span className={styles.categoryName}>{category.label}</span>
                  <span className={styles.categoryCount}>
                    {category.alternativeCount} free{' '}
                    {category.alternativeCount === 1 ? 'tool' : 'tools'}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={styles.section} id="catalog">
        <div className="shell">
          <header className={styles.sectionHead}>
            <div>
              <p className="kicker">The index</p>
              <h2 className={styles.sectionHeadTitle}>Replacements, not trials.</h2>
            </div>
            <p className={styles.sectionHeadMeta}>
              {alternativeEntries.length} tools / {categories.length} categories
            </p>
          </header>

          <p className={styles.catalogIntro}>
            Each row names the paid product, its list price, and the free tool that does the job.
            Every entry is committed to the repository as JSON and validated before the site is
            built.
          </p>

          <ul className={styles.catalog} role="list">
            {tools.map((item) => (
              <li className={styles.catalogRow} key={item.slug}>
                <div>
                  <h3 className={styles.catalogRowName}>
                    <a href={item.website}>{item.name}</a>
                  </h3>
                  <p className={styles.catalogRowTagline}>{item.description}</p>
                </div>
                <div className={styles.catalogRowMeta}>
                  <span className="tag">{item.category}</span>
                  <span className={item.license === 'Free tier' ? 'tag tag--free' : 'tag'}>
                    {item.license}
                  </span>
                </div>
                <div className={styles.catalogRowReplaces}>
                  <p className={styles.catalogRowLabel}>Replaces</p>
                  {item.replacedTools.map((paidTool) => (
                    <p className={styles.catalogRowReplacement} key={paidTool.slug}>
                      <span className="strike">{paidTool.name}</span>
                      <span className="price">{paidTool.pricing.amount}</span>
                    </p>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={`${styles.section} ${styles.sectionRuled}`} id="free">
        <div className="shell">
          <header className={styles.sectionHead}>
            <div>
              <p className="kicker">Constraints</p>
              <h2 className={styles.sectionHeadTitle}>Free to host. Free to run.</h2>
            </div>
            <p className={styles.sectionHeadMeta}>Documented in the repository</p>
          </header>

          <div className={styles.rules}>
            <article className={styles.rule}>
              <h3>No server to pay for</h3>
              <p>
                Every page is written as static HTML at build time. Hosting is a CDN upload, so
                there is no database or server bill.
              </p>
            </article>
            <article className={styles.rule}>
              <h3>The data is public</h3>
              <p>
                The catalog is one JSON file in the repository. Every entry, price, and licence can
                be read without an account.
              </p>
            </article>
            <article className={styles.rule}>
              <h3>Refreshed on a schedule</h3>
              <p>
                A scheduled job updates public repository metadata and commits it back. No paid API
                runs when you browse.
              </p>
            </article>
          </div>

          <p className={styles.rulesNote}>
            If a feature needs a paid service at runtime, it does not ship.
          </p>
        </div>
      </section>
    </>
  );
}
