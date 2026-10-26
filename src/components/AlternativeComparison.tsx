'use client';

import { useMemo, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import {
  buildCompareRows,
  compareUrl,
  COMPARE_LIMIT,
  COMPARE_MIN,
  COMPARE_PARAM,
  parseCompareParam,
  toggleCompare,
  type CompareTool,
} from '@/lib/compare';
import styles from './AlternativeComparison.module.css';

type AlternativeComparisonProps = {
  tools: CompareTool[];
  children: ReactNode;
};

const locationListeners = new Set<() => void>();

function subscribeToLocation(onChange: () => void): () => void {
  locationListeners.add(onChange);
  window.addEventListener('popstate', onChange);

  return () => {
    locationListeners.delete(onChange);
    window.removeEventListener('popstate', onChange);
  };
}

function readLocationSearch(): string {
  return window.location.search;
}

function readServerLocationSearch(): string {
  return '';
}

function replaceCompareUrl(selected: readonly string[]): void {
  window.history.replaceState(null, '', compareUrl(window.location.href, selected));

  for (const listener of locationListeners) {
    listener();
  }
}

export default function AlternativeComparison({ tools, children }: AlternativeComparisonProps) {
  const [rejections, setRejections] = useState(0);
  const search = useSyncExternalStore(
    subscribeToLocation,
    readLocationSearch,
    readServerLocationSearch,
  );

  const order = useMemo(() => tools.map((tool) => tool.slug), [tools]);
  const bySlug = useMemo(() => new Map(tools.map((tool) => [tool.slug, tool])), [tools]);
  const selected = useMemo(
    () => parseCompareParam(new URLSearchParams(search).get(COMPARE_PARAM), order),
    [search, order],
  );

  function handleToggle(slug: string) {
    const next = toggleCompare(selected, slug, order);

    if (next.rejected) {
      setRejections((count) => count + 1);
      return;
    }

    setRejections(0);
    replaceCompareUrl(next.selected);
  }

  function clearSelection() {
    setRejections(0);
    replaceCompareUrl([]);
  }

  const selectedTools = selected.flatMap((slug) => {
    const tool = bySlug.get(slug);

    return tool ? [tool] : [];
  });
  const canCompare = tools.length >= COMPARE_MIN;
  const rows = selectedTools.length >= COMPARE_MIN ? buildCompareRows(selectedTools) : [];

  return (
    <>
      {canCompare ? (
        <fieldset className={styles.picker}>
          <legend className={styles.pickerLegend}>Compare alternatives</legend>
          <p className={styles.pickerHint}>
            Choose two or three to line up their attributes side by side.
          </p>
          <noscript>
            <p className={styles.pickerHint}>
              Comparison needs JavaScript. The full alternatives list below works without it.
            </p>
          </noscript>

          <ul className={styles.pickerList} role="list">
            {tools.map((tool) => (
              <li key={tool.slug}>
                <label className={styles.pickerOption}>
                  <input
                    type="checkbox"
                    checked={selected.includes(tool.slug)}
                    aria-label={`Compare ${tool.name}`}
                    onChange={() => handleToggle(tool.slug)}
                  />
                  <span className={styles.pickerName}>{tool.name}</span>
                  <span className={styles.pickerMeta}>{tool.license}</span>
                </label>
              </li>
            ))}
          </ul>

          <div className={styles.pickerActions}>
            <p className={styles.pickerCount} aria-live="polite">
              {selected.length} of {COMPARE_LIMIT} selected
            </p>
            {selected.length >= COMPARE_MIN ? (
              <a className="button button--primary" href="#compare">
                Compare selected
              </a>
            ) : (
              <p className={styles.pickerHint}>Select at least two.</p>
            )}
            {selected.length > 0 ? (
              <button type="button" className={styles.clear} onClick={clearSelection}>
                Clear
              </button>
            ) : null}
          </div>

          {rejections > 0 ? (
            <p key={rejections} className={styles.limit} role="alert">
              You can compare {COMPARE_LIMIT} alternatives at most. Clear one to choose another.
            </p>
          ) : null}
        </fieldset>
      ) : null}

      {children}

      {rows.length > 0 ? (
        <section className={styles.compare} id="compare" aria-labelledby="compare-title">
          <header className={styles.compareHead}>
            <h3 className={styles.compareTitle} id="compare-title">
              Side-by-side comparison
            </h3>
            <p className={styles.compareNote}>
              The best value is marked only where the data is comparable across every selected tool.
              Unknown means the catalog has no repository metadata for that field.
            </p>
          </header>

          <div
            className={styles.tableWrap}
            role="region"
            aria-label="Comparison table"
            tabIndex={0}
          >
            <table className={styles.table}>
              <caption className="visually-hidden">
                Selected alternatives compared by attribute
              </caption>
              <thead>
                <tr>
                  <th scope="col">Attribute</th>
                  {selectedTools.map((tool) => (
                    <th scope="col" key={tool.slug}>
                      <a href={tool.website}>{tool.name}</a>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.key}>
                    <th scope="row">{row.label}</th>
                    {row.cells.map((cell) => (
                      <td key={cell.slug} className={cell.best ? styles.bestCell : undefined}>
                        <span className={cell.unknown ? styles.unknown : undefined}>
                          {cell.text}
                        </span>
                        {cell.best ? <span className={styles.bestLabel}>Best</span> : null}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </>
  );
}
