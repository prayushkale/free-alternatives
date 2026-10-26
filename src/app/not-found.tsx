import type { Metadata } from 'next';
import Link from 'next/link';
import styles from './not-found.module.css';

export const metadata: Metadata = {
  title: 'Page not found',
  description: 'This address is not part of the Free Alternatives index.',
};

export default function NotFound() {
  return (
    <section className={styles.notFound}>
      <div className="shell">
        <p className="kicker">404</p>
        <h1 className={styles.title}>Nothing at this address.</h1>
        <p className={styles.copy}>
          This address is not part of the Free Alternatives index. The tool you are looking for may
          still be in it, or you can start from a category on the home page.
        </p>
        <Link className="button button--primary" href="/#catalog">
          Back to the index
        </Link>
      </div>
    </section>
  );
}
