'use client';

import { useMemo } from 'react';
import {
  activeFilterCount,
  applyBrowseState,
  browseUrl,
  parseBrowseState,
  SORT_KEYS,
  type BrowseState,
  type SortKey,
} from '@/lib/browse';
import type { RankedAlternative } from '@/lib/detail';
import { PLATFORMS, PRICING_MODELS, type Platform, type PricingModel } from '@/lib/filter-values';
import { formatDate, formatScore } from '@/lib/format';
import { LICENSE_GROUPS, type LicenseGroup } from '@/lib/license-groups';
import type { RankingFactor } from '@/lib/ranking.config';
import { replaceLocation, useLocationSearch } from './useLocationSearch';
import styles from './AlternativeBrowser.module.css';

type AlternativeBrowserProps = {
  alternatives: RankedAlternative[];
};

const SORT_LABELS: Record<SortKey, string> = {
  overall: 'Overall score',
  activity: 'Repository activity',
  popularity: 'Popularity (stars)',
  license: 'Licence type',
};

const LICENSE_LABELS: Record<LicenseGroup, string> = {
  open: 'Open licence',
  'source-available': 'Source-available',
  'free-tier': 'Free tier',
  proprietary: 'Proprietary',
  unknown: 'Unclassified',
};

const PRICING_LABELS: Record<PricingModel, string> = {
  free: 'Free',
  freemium: 'Freemium',
  'open-core': 'Open core',
  'paid-support': 'Paid support',
};

const FACTOR_LABELS: Record<RankingFactor, string> = {
  openness: 'Licence openness',
  activity: 'Repository activity',
  traction: 'Popularity',
  coverage: 'Feature coverage',
  cost: 'Cost',
};

function orderedSelection<T extends string>(selected: readonly T[], values: readonly T[]): T[] {
  return values.filter((value) => selected.includes(value));
}

function toggled<T>(selected: readonly T[], value: T): T[] {
  return selected.includes(value)
    ? selected.filter((item) => item !== value)
    : [...selected, value];
}

export default function AlternativeBrowser({ alternatives }: AlternativeBrowserProps) {
  const search = useLocationSearch();
  const view = useMemo(() => parseBrowseState(search), [search]);
  const visible = useMemo(() => applyBrowseState(alternatives, view), [alternatives, view]);
  const filterCount = activeFilterCount(view);

  function update(next: Partial<BrowseState>) {
    const current = parseBrowseState(window.location.search);

    replaceLocation(browseUrl(window.location.href, { ...current, ...next }));
  }

  function togglePlatform(platform: Platform) {
    update({ platforms: orderedSelection(toggled(view.platforms, platform), PLATFORMS) });
  }

  function togglePricing(pricing: PricingModel) {
    update({ pricing: orderedSelection(toggled(view.pricing, pricing), PRICING_MODELS) });
  }

  function resetFilters() {
    update({ platforms: [], license: null, selfHostable: null, pricing: [] });
  }

  return (
    <>
      <form
        className={styles.controls}
        aria-label="Sort and filter alternatives"
        onSubmit={(event) => event.preventDefault()}
      >
        <div className={styles.controlsHead}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Sort by</span>
            <select
              aria-label="Sort alternatives by"
              value={view.sort}
              onChange={(event) => update({ sort: event.target.value as SortKey })}
            >
              {SORT_KEYS.map((sort) => (
                <option key={sort} value={sort}>
                  {SORT_LABELS[sort]}
                </option>
              ))}
            </select>
          </label>

          <p className={styles.resultCount} aria-live="polite">
            Showing {visible.length} of {alternatives.length}
          </p>
        </div>

        <p className={styles.sortHint}>
          Activity and popularity use repository metadata; without it, the overall score decides.
        </p>

        <noscript>
          <p className={styles.noscript}>
            Sorting and filtering need JavaScript. The full list below works without it.
          </p>
        </noscript>

        <fieldset className={styles.group}>
          <legend className={styles.legend}>Platform</legend>
          <ul className={styles.options} role="list">
            {PLATFORMS.map((platform) => (
              <li key={platform}>
                <label className={styles.option}>
                  <input
                    type="checkbox"
                    checked={view.platforms.includes(platform)}
                    onChange={() => togglePlatform(platform)}
                  />
                  <span>{platform}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>

        <fieldset className={styles.group}>
          <legend className={styles.legend}>Pricing model</legend>
          <ul className={styles.options} role="list">
            {PRICING_MODELS.map((pricing) => (
              <li key={pricing}>
                <label className={styles.option}>
                  <input
                    type="checkbox"
                    checked={view.pricing.includes(pricing)}
                    onChange={() => togglePricing(pricing)}
                  />
                  <span>{PRICING_LABELS[pricing]}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>

        <div className={styles.selects}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Licence</span>
            <select
              aria-label="Filter by licence"
              value={view.license ?? ''}
              onChange={(event) =>
                update({
                  license: event.target.value === '' ? null : (event.target.value as LicenseGroup),
                })
              }
            >
              <option value="">Any licence</option>
              {LICENSE_GROUPS.map((group) => (
                <option key={group} value={group}>
                  {LICENSE_LABELS[group]}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Self-hostable</span>
            <select
              aria-label="Filter by self-hostability"
              value={view.selfHostable === null ? '' : view.selfHostable ? 'yes' : 'no'}
              onChange={(event) =>
                update({
                  selfHostable: event.target.value === '' ? null : event.target.value === 'yes',
                })
              }
            >
              <option value="">Any</option>
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select>
          </label>
        </div>

        {filterCount > 0 ? (
          <div className={styles.actions}>
            <button type="button" className={styles.clear} onClick={resetFilters}>
              Clear filters ({filterCount})
            </button>
          </div>
        ) : null}
      </form>

      {visible.length === 0 ? (
        <div className={styles.empty} role="status">
          <p className={styles.emptyTitle}>No alternatives match these filters.</p>
          <p className={styles.emptyText}>
            Widen the filters or clear them to see every alternative for this paid tool.
          </p>
          <button type="button" className="button button--primary" onClick={resetFilters}>
            Reset filters
          </button>
        </div>
      ) : (
        <ol className={styles.cards} role="list">
          {visible.map((item, index) => (
            <AlternativeCard key={item.entry.slug} alternative={item} rank={index + 1} />
          ))}
        </ol>
      )}
    </>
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

      <details className={styles.why}>
        <summary className={styles.whySummary}>Why this rank</summary>
        <div className={styles.whyBody}>
          <table className={styles.factorTable}>
            <caption className="visually-hidden">Score breakdown for {entry.name}</caption>
            <thead>
              <tr>
                <th scope="col">Factor</th>
                <th scope="col">Points</th>
                <th scope="col">Weight</th>
              </tr>
            </thead>
            <tbody>
              {ranking.breakdown.map((factor) => (
                <tr
                  key={factor.factor}
                  className={factor.available ? undefined : styles.unavailable}
                >
                  <th scope="row">
                    <span className={styles.factorName}>{FACTOR_LABELS[factor.factor]}</span>
                    <span className={styles.factorReason}>{factor.reason}</span>
                  </th>
                  <td>{factor.available ? formatScore(factor.score) : '—'}</td>
                  <td>{formatScore(factor.weight)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={styles.whyNote}>
            Points add up to the score. Factors without data are left out and the remaining weights
            are renormalised.
          </p>
        </div>
      </details>

      <ul className={styles.links} role="list">
        <li>
          <a href={entry.website}>Site</a>
        </li>
        {entry.repo ? (
          <li>
            <a href={entry.repo}>Repo</a>
          </li>
        ) : null}
        <li>
          <a href={entry.sourceUrl}>Source</a>
        </li>
        {issueUrl ? (
          <li>
            <a href={issueUrl}>Report an issue</a>
          </li>
        ) : null}
      </ul>
    </li>
  );
}
