import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { findAlternative, toolStaticParams } from '@/lib/routes';
import styles from './page.module.css';

export const dynamicParams = false;

type ToolPageProps = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
  return toolStaticParams();
}

export async function generateMetadata({ params }: ToolPageProps): Promise<Metadata> {
  const { slug } = await params;
  const alternative = findAlternative(slug);

  if (!alternative) {
    return { title: 'Tool not found' };
  }

  return {
    title: alternative.name,
    description: alternative.description,
  };
}

export default async function ToolPage({ params }: ToolPageProps) {
  const { slug } = await params;
  const alternative = findAlternative(slug);

  if (!alternative) {
    notFound();
  }

  return (
    <article className={styles.tool}>
      <div className="shell">
        <p className="kicker">Tool page</p>
        <h1 className={styles.title}>{alternative.name}</h1>
        <p className={styles.tagline}>{alternative.description}</p>

        <dl className={styles.meta}>
          <div>
            <dt>Category</dt>
            <dd>{alternative.category}</dd>
          </div>
          <div>
            <dt>Licence</dt>
            <dd>{alternative.license}</dd>
          </div>
          <div>
            <dt>Platforms</dt>
            <dd>{alternative.platforms.join(', ')}</dd>
          </div>
        </dl>

        <p className={styles.note}>
          This route is a static placeholder. The full swap, price, and outbound links arrive in the
          detail-page milestone.
        </p>

        <Link className="button button--ghost" href="/#catalog">
          Back to the index
        </Link>
      </div>
    </article>
  );
}
