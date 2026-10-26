import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import AlternativeComparison from '@/components/AlternativeComparison';
import JsonLd from '@/components/JsonLd';
import type { CatalogEntry } from '@/lib/catalog';
import { categoryLabel } from '@/lib/categories';
import { toCompareTool } from '@/lib/compare-data';
import {
  formatDate,
  formatScore,
  rankedAlternativesFor,
  summarizeAlternative,
  type RankedAlternative,
} from '@/lib/detail';
import { findAlternative, findPaidTool, toolStaticParams } from '@/lib/routes';
import type { PaidTool } from '@/lib/schema';
import { alternativeSeo, metadataFor, paidToolSeo } from '@/lib/seo';
import { itemListSchema, softwareApplicationSchema } from '@/lib/structured-data';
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
  const paidTool = findPaidTool(slug);

  if (paidTool) {
    return metadataFor(paidToolSeo(paidTool));
  }

  const alternative = findAlternative(slug);

  if (!alternative) {
    return { title: 'Tool not found', robots: { index: false, follow: false } };
  }

  return metadataFor(alternativeSeo(alternative));
}

export default async function ToolPage({ params }: ToolPageProps) {
  const { slug } = await params;
  const paidTool = findPaidTool(slug);

  if (paidTool) {
    return (
      <PaidToolDetail paidTool={paidTool} alternatives={rankedAlternativesFor(paidTool.slug)} />
    );
  }

  const alternative = findAlternative(slug);

  if (!alternative) {
    notFound();
  }

  return <AlternativeDetail alternative={alternative} />;
}

function BackLink() {
  return (
    <Link className={styles.back} href="/#catalog">
      Back to the index
    </Link>
  );
}

function OutboundLinks({
  website,
  repo,
  sourceUrl,
  issueUrl,
}: {
  website: string;
  repo?: string;
  sourceUrl: string;
  issueUrl?: string;
}) {
  return (
    <ul className={styles.links} role="list">
      <li>
        <a href={website}>Site</a>
      </li>
      {repo ? (
        <li>
          <a href={repo}>Repo</a>
        </li>
      ) : null}
      <li>
        <a href={sourceUrl}>Source</a>
      </li>
      {issueUrl ? (
        <li>
          <a href={issueUrl}>Report an issue</a>
        </li>
      ) : null}
    </ul>
  );
}

function PaidToolDetail({
  paidTool,
  alternatives,
}: {
  paidTool: PaidTool;
  alternatives: RankedAlternative[];
}) {
  const compareTools = alternatives.map(toCompareTool);

  return (
    <article className={styles.page}>
      <JsonLd
        data={itemListSchema(
          `${paidTool.name} alternatives`,
          alternatives.map((item) => ({ name: item.entry.name, path: `/t/${item.entry.slug}` })),
        )}
      />
      <div className="shell">
        <BackLink />

        <header className={styles.header}>
          <p className="kicker">
            <Link className={styles.categoryLink} href={`/c/${paidTool.category}`}>
              {categoryLabel(paidTool.category)}
            </Link>{' '}
            · paid tool
          </p>
          <h1 className={styles.title}>{paidTool.name} alternatives</h1>
          <p className={styles.summary}>{paidTool.description}</p>

          <dl className={styles.meta}>
            <div>
              <dt>Vendor</dt>
              <dd>{paidTool.vendor}</dd>
            </div>
            <div>
              <dt>List price</dt>
              <dd>
                <span className="price">{paidTool.pricing.amount}</span>
              </dd>
            </div>
            <div>
              <dt>Free alternatives</dt>
              <dd>{alternatives.length}</dd>
            </div>
          </dl>
        </header>

        <section className={styles.section} aria-labelledby="alternatives-title">
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle} id="alternatives-title">
              Free alternatives
            </h2>
            <p className={styles.sectionNote}>
              Highest score first. The score weighs licence openness, repository activity, traction,
              feature coverage, and cost; factors without data are left out and the rest are
              reweighted.
            </p>
          </div>

          <AlternativeComparison tools={compareTools}>
            <ol className={styles.cards} role="list">
              {alternatives.map((item, index) => (
                <AlternativeCard key={item.entry.slug} alternative={item} rank={index + 1} />
              ))}
            </ol>
          </AlternativeComparison>
        </section>
      </div>
    </article>
  );
}

function AlternativeCard({ alternative, rank }: { alternative: RankedAlternative; rank: number }) {
  const { entry, ranking, activity, stars, issueUrl } = alternative;

  return (
    <li className={styles.card} data-score={ranking.score}>
      <div className={styles.cardHead}>
        <p className={styles.rank} aria-hidden="true">
          {String(rank).padStart(2, '0')}
        </p>
        <h3 className={styles.cardName}>
          <a href={entry.website}>{entry.name}</a>
        </h3>
        <p className={styles.score}>
          <span className="visually-hidden">Ranking score </span>
          {formatScore(ranking.score)}
          <span className={styles.scoreMax}>/100</span>
        </p>
      </div>

      <p className={styles.cardDescription}>{entry.description}</p>

      <dl className={styles.cardMeta}>
        <div>
          <dt>Licence</dt>
          <dd>{entry.license}</dd>
        </div>
        <div>
          <dt>Platforms</dt>
          <dd>{entry.platforms.join(', ')}</dd>
        </div>
        <div>
          <dt>Self-hostable</dt>
          <dd>{entry.selfHostable ? 'Yes' : 'No'}</dd>
        </div>
        <div>
          <dt>Repo activity</dt>
          <dd>{activity}</dd>
        </div>
        {stars ? (
          <div>
            <dt>GitHub stars</dt>
            <dd>{stars}</dd>
          </div>
        ) : null}
        <div>
          <dt>Last verified</dt>
          <dd>{formatDate(entry.verifiedAt)}</dd>
        </div>
      </dl>

      <OutboundLinks
        website={entry.website}
        repo={entry.repo}
        sourceUrl={entry.sourceUrl}
        issueUrl={issueUrl}
      />
    </li>
  );
}

function AlternativeDetail({ alternative }: { alternative: CatalogEntry }) {
  const summary = summarizeAlternative(alternative);

  return (
    <article className={styles.page}>
      <JsonLd data={softwareApplicationSchema(alternative)} />
      <div className="shell">
        <BackLink />

        <header className={styles.header}>
          <p className="kicker">
            <Link className={styles.categoryLink} href={`/c/${alternative.category}`}>
              {categoryLabel(alternative.category)}
            </Link>{' '}
            · free alternative
          </p>
          <h1 className={styles.title}>{alternative.name}</h1>
          <p className={styles.summary}>{alternative.description}</p>

          <dl className={styles.meta}>
            <div>
              <dt>Licence</dt>
              <dd>{alternative.license}</dd>
            </div>
            <div>
              <dt>Platforms</dt>
              <dd>{alternative.platforms.join(', ')}</dd>
            </div>
            <div>
              <dt>Self-hostable</dt>
              <dd>{alternative.selfHostable ? 'Yes' : 'No'}</dd>
            </div>
            <div>
              <dt>Pricing model</dt>
              <dd>{alternative.pricingModel}</dd>
            </div>
            <div>
              <dt>Language</dt>
              <dd>{alternative.language}</dd>
            </div>
            <div>
              <dt>Repo activity</dt>
              <dd>{summary.activity}</dd>
            </div>
            {summary.stars ? (
              <div>
                <dt>GitHub stars</dt>
                <dd>{summary.stars}</dd>
              </div>
            ) : null}
            <div>
              <dt>Last verified</dt>
              <dd>{formatDate(alternative.verifiedAt)}</dd>
            </div>
          </dl>
        </header>

        <section className={styles.section} aria-labelledby="replaces-title">
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle} id="replaces-title">
              Replaces
            </h2>
            <p className={styles.sectionNote}>
              The paid products this tool can replace, at their public list price.
            </p>
          </div>

          <ul className={styles.replaces} role="list">
            {alternative.replacedTools.map((paidTool) => (
              <li className={styles.replace} key={paidTool.slug}>
                <p className={styles.replaceName}>
                  <span className="strike">{paidTool.name}</span>
                  <span className="price">{paidTool.pricing.amount}</span>
                </p>
                <Link className={styles.replaceLink} href={`/t/${paidTool.slug}`}>
                  See all {paidTool.name} alternatives
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <OutboundLinks
          website={alternative.website}
          repo={alternative.repo}
          sourceUrl={alternative.sourceUrl}
          issueUrl={summary.issueUrl}
        />
      </div>
    </article>
  );
}
