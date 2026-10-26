import Link from 'next/link';
import ThemeToggle from './ThemeToggle';
import styles from './SiteHeader.module.css';

const links = [
  { href: '/#catalog', label: 'Catalog' },
  { href: '/#free', label: 'Why free' },
];

export default function SiteHeader() {
  return (
    <header className={styles.siteHeader}>
      <div className={`shell ${styles.inner}`}>
        <Link className={styles.wordmark} href="/">
          <span>free</span>
          <span className={styles.mark} aria-hidden="true">
            /
          </span>
          <span>alternatives</span>
        </Link>
        <div className={styles.actions}>
          <nav aria-label="Primary">
            <ul className={styles.siteNav} role="list">
              {links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href}>{link.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
