'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, FocusEvent, FormEvent, KeyboardEvent, MouseEvent } from 'react';
import { searchAlternatives, suggestAlternatives, type SearchItem } from '@/lib/search';
import styles from './SearchCombobox.module.css';

type CategoryLink = { name: string; count: number };

type PopularTool = { slug: string; name: string; replaces: string };

type SearchComboboxProps = {
  items: SearchItem[];
  popularSearches: string[];
  popularTools: PopularTool[];
  categories: CategoryLink[];
};

export default function SearchCombobox({
  items,
  popularSearches,
  popularTools,
  categories,
}: SearchComboboxProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const baseId = useId();
  const inputId = `${baseId}-input`;
  const listboxId = `${baseId}-listbox`;
  const popularSearchesId = `${baseId}-popular-searches`;
  const popularToolsId = `${baseId}-popular-tools`;
  const categoriesId = `${baseId}-categories`;
  const nearestId = `${baseId}-nearest`;
  const noResultsCategoriesId = `${baseId}-no-results-categories`;

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const results = useMemo(() => searchAlternatives(query, items), [query, items]);
  const nearest = useMemo(
    () => (results.length > 0 ? [] : suggestAlternatives(query, items)),
    [results, query, items],
  );
  const trimmedQuery = query.trim();
  const showResults = open && trimmedQuery.length > 0;
  const showListbox = showResults && results.length > 0;

  useEffect(() => {
    if (!showResults || activeIndex < 0) {
      return;
    }

    document.getElementById(`${listboxId}-option-${activeIndex}`)?.scrollIntoView({
      block: 'nearest',
    });
  }, [activeIndex, listboxId, showResults]);

  function optionId(index: number) {
    return `${listboxId}-option-${index}`;
  }

  function selectItem(item: SearchItem) {
    setOpen(false);
    setActiveIndex(-1);
    router.push(`/t/${item.slug}`);
  }

  function searchFor(term: string) {
    setQuery(term);
    setActiveIndex(-1);
    setOpen(true);
    inputRef.current?.focus();
  }

  function clearSearch() {
    setQuery('');
    setActiveIndex(-1);
    setOpen(false);
    inputRef.current?.focus();
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    setQuery(event.target.value);
    setActiveIndex(-1);
    setOpen(true);
  }

  function handleFocus() {
    if (trimmedQuery) {
      setOpen(true);
    }
  }

  function handleBlur(event: FocusEvent<HTMLFormElement>) {
    const next = event.relatedTarget;

    if (!(next instanceof Node) || !event.currentTarget.contains(next)) {
      setOpen(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const item = results[activeIndex >= 0 ? activeIndex : 0];

    if (showResults && item) {
      selectItem(item);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      if (showResults) {
        event.preventDefault();
        setOpen(false);
        setActiveIndex(-1);
      }

      inputRef.current?.focus();
      return;
    }

    if (!showResults || results.length === 0) {
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((current) => (current + 1 >= results.length ? 0 : current + 1));
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((current) => (current <= 0 ? results.length - 1 : current - 1));
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();

      const item = results[activeIndex >= 0 ? activeIndex : 0];

      if (item) {
        selectItem(item);
      }
    }
  }

  function handleShortcutClick(event: MouseEvent<HTMLAnchorElement>, term: string) {
    event.preventDefault();
    searchFor(term);
  }

  return (
    <form role="search" className={styles.search} onSubmit={handleSubmit} onBlur={handleBlur}>
      <div className={styles.field}>
        <label className="visually-hidden" htmlFor={inputId}>
          Search tools
        </label>
        <input
          ref={inputRef}
          id={inputId}
          className={styles.input}
          type="text"
          role="combobox"
          aria-expanded={showListbox}
          aria-controls={showListbox ? listboxId : undefined}
          aria-haspopup={showListbox ? 'listbox' : undefined}
          aria-autocomplete="list"
          aria-activedescendant={
            showResults && activeIndex >= 0 ? optionId(activeIndex) : undefined
          }
          autoComplete="off"
          spellCheck={false}
          placeholder="Search a tool or the paid app it replaces"
          value={query}
          onChange={handleChange}
          onFocus={handleFocus}
          onKeyDown={handleKeyDown}
        />

        <p className="visually-hidden" role="status">
          {showResults
            ? `${results.length} ${results.length === 1 ? 'tool' : 'tools'} available.`
            : ''}
        </p>

        {showResults ? (
          results.length > 0 ? (
            <div
              id={listboxId}
              role="listbox"
              aria-label="Tool suggestions"
              className={styles.panel}
            >
              {results.map((item, index) => (
                <a
                  key={item.slug}
                  id={optionId(index)}
                  role="option"
                  aria-selected={index === activeIndex}
                  className={styles.option}
                  href={`/t/${item.slug}`}
                  tabIndex={-1}
                  onMouseEnter={() => setActiveIndex(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={(event) => {
                    event.preventDefault();
                    selectItem(item);
                  }}
                >
                  <span className={styles.optionName}>{item.name}</span>
                  <span className={styles.optionTagline}>{item.description}</span>
                  <span className={styles.optionMeta}>
                    {item.category} · {item.license} · replaces{' '}
                    {item.replacedTools.map((paidTool) => paidTool.name).join(', ')}
                  </span>
                </a>
              ))}
            </div>
          ) : (
            <div
              id={listboxId}
              className={`${styles.panel} ${styles.recoveryPanel}`}
              role="region"
              aria-label="No results"
            >
              <p className={styles.noResults}>No tools match “{trimmedQuery}”.</p>
              <p className={styles.noResultsHint}>Check the spelling, or start from a category.</p>

              {nearest.length > 0 ? (
                <section className={styles.recoveryGroup} aria-labelledby={nearestId}>
                  <p className={styles.groupLabel} id={nearestId}>
                    Closest matches
                  </p>
                  <ul className={styles.popularList} role="list">
                    {nearest.map((item) => (
                      <li key={item.slug} className={styles.popularItem}>
                        <a href={`/t/${item.slug}`}>
                          {item.name}
                          <span className={styles.popularReplaces}>
                            replaces{' '}
                            {item.replacedTools.map((paidTool) => paidTool.name).join(', ')}
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              <section className={styles.recoveryGroup} aria-labelledby={noResultsCategoriesId}>
                <p className={styles.groupLabel} id={noResultsCategoriesId}>
                  Browse by category
                </p>
                <ul className={styles.categoryList} role="list">
                  {categories.map((category) => (
                    <li key={category.name}>
                      <a
                        className={styles.category}
                        href="#catalog"
                        onClick={(event) => handleShortcutClick(event, category.name)}
                      >
                        {category.name}
                        <span className={styles.categoryCount}>{category.count}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>

              <button type="button" className={styles.clear} onClick={clearSearch}>
                Clear search
              </button>
            </div>
          )
        ) : null}
      </div>

      <div className={styles.emptyState} inert={showResults}>
        <section className={styles.group} aria-labelledby={popularSearchesId}>
          <h2 className={styles.groupLabel} id={popularSearchesId}>
            Popular searches
          </h2>
          <ul className={styles.chipList} role="list">
            {popularSearches.map((term) => (
              <li key={term}>
                <a
                  className={styles.chip}
                  href="#catalog"
                  onClick={(event) => handleShortcutClick(event, term)}
                >
                  {term}
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.group} aria-labelledby={popularToolsId}>
          <h2 className={styles.groupLabel} id={popularToolsId}>
            Popular tools
          </h2>
          <ul className={styles.popularList} role="list">
            {popularTools.map((tool) => (
              <li key={tool.slug} className={styles.popularItem}>
                <a href={`/t/${tool.slug}`}>
                  {tool.name}
                  <span className={styles.popularReplaces}>
                    replaces <span className="strike">{tool.replaces}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.group} aria-labelledby={categoriesId}>
          <h2 className={styles.groupLabel} id={categoriesId}>
            Browse by category
          </h2>
          <ul className={styles.categoryList} role="list">
            {categories.map((category) => (
              <li key={category.name}>
                <a
                  className={styles.category}
                  href="#catalog"
                  onClick={(event) => handleShortcutClick(event, category.name)}
                >
                  {category.name}
                  <span className={styles.categoryCount}>{category.count}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </form>
  );
}
