import Link from 'next/link';
import { catalog, formatUpdatedAt } from '@/lib/catalog';
import styles from './SiteFooter.module.css';

export default function SiteFooter() {
  const updated = formatUpdatedAt(catalog.updatedAt);

  return (
    <footer className={styles.siteFooter}>
      <div className={`shell ${styles.inner}`}>
        <div>
          <Link className={styles.wordmark} href="/">
            <span>free</span>
            <span className={styles.mark} aria-hidden="true">
              /
            </span>
            <span>alternatives</span>
          </Link>
          <p className={styles.line}>Built to stay free to host, free to run, and free to fork.</p>
        </div>
        <div className={styles.meta}>
          <p>Updated {updated}</p>
          <p>Static output. No tracking.</p>
        </div>
      </div>
    </footer>
  );
}
