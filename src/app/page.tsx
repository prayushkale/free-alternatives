import { catalog, featuredAlternatives, formatUpdatedAt, sortedAlternatives } from '@/lib/catalog';
import styles from './page.module.css';

export default function HomePage() {
  const featured = featuredAlternatives(4);
  const tools = sortedAlternatives();
  const categories = new Set(catalog.items.map((item) => item.category)).size;
  const updated = formatUpdatedAt(catalog.updatedAt);

  return (
    <>
      <section className={styles.hero}>
        <div className={`shell ${styles.heroGrid}`}>
          <div>
            <p className="kicker">A public index of software you can stop renting</p>
            <h1 className={styles.heroTitle}>The free version already exists.</h1>
            <p className={styles.heroLede}>
              A cross-referenced index of free and open-source tools that replace paid software. No
              trials, no seats, no card required.
            </p>
            <div className={styles.heroActions}>
              <a className="button button--primary" href="#catalog">
                Browse the index
              </a>
              <a className="button button--ghost" href="#free">
                How this stays free
              </a>
            </div>
            <p className={styles.heroNote}>
              {catalog.items.length} tools, reviewed by hand. No accounts, no tracking, no affiliate
              links.
            </p>
          </div>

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
                  const paid = item.replaces[0];
                  if (!paid) return null;

                  return (
                    <tr key={item.slug}>
                      <td className={styles.ledgerPaid}>
                        <span className="strike">{paid.name}</span>
                        <span className="price">{paid.price}</span>
                      </td>
                      <td className={styles.ledgerFree}>
                        <a href={item.url}>{item.name}</a>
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
      </section>

      <section className={styles.section} id="catalog">
        <div className="shell">
          <header className={styles.sectionHead}>
            <div>
              <p className="kicker">The index</p>
              <h2 className={styles.sectionHeadTitle}>Replacements, not trials.</h2>
            </div>
            <p className={styles.sectionHeadMeta}>
              {catalog.items.length} tools / {categories} categories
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
                    <a href={item.url}>{item.name}</a>
                  </h3>
                  <p className={styles.catalogRowTagline}>{item.tagline}</p>
                </div>
                <div className={styles.catalogRowMeta}>
                  <span className="tag">{item.category}</span>
                  <span className={item.license === 'Free tier' ? 'tag tag--free' : 'tag'}>
                    {item.license}
                  </span>
                </div>
                <div className={styles.catalogRowReplaces}>
                  <p className={styles.catalogRowLabel}>Replaces</p>
                  {item.replaces.map((replacement) => (
                    <p className={styles.catalogRowReplacement} key={replacement.name}>
                      <span className="strike">{replacement.name}</span>
                      <span className="price">{replacement.price}</span>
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
