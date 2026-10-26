# Plan

The project ships in small, testable milestones. Every exit criterion is binary: a command passes,
an artifact exists, or an observable behaviour works. A milestone is not done because the code
exists; it is done when its criteria pass in a clean checkout.

## The constraint gate

Every milestone must satisfy all of these before it ships:

- The build output stays static. No SSR adapter, server endpoint, database, or CMS.
- No paid service, hosted API, or custom secret is required at build or runtime.
- Catalog data stays in committed JSON.
- `npm run verify` passes.
- Documentation and tests match the shipped behaviour.

If a milestone cannot meet the gate, it is redesigned, not shipped with an exception.

## Milestones at a glance

| Milestone | Outcome                                                       | Status  |
| --------- | ------------------------------------------------------------- | ------- |
| M0        | Repository scaffolding, app shell, schema, seed catalog, docs | Done    |
| M1        | Trustworthy dataset and validation in CI                      | Next    |
| M2        | Client-side search and filters                                | Planned |
| M3        | Static detail page per alternative                            | Planned |
| M4        | Daily metadata refresh on a free schedule                     | Done    |
| M5        | Transparent, deterministic ranking                            | Planned |
| M6        | Free static deployment with previews and smoke checks         | Planned |

## M0 — Scaffolding and constraints

**Status:** Done.

**Outcome:** A clean clone can install, run, test, and build the shell, and the project's rules are
written down.

**Scope**

- Next.js App Router project with `output: 'export'`, TypeScript strict, Tailwind, Vitest, Prettier.
- Design tokens exposed through the Tailwind theme, base styles, home shell, `/t/[slug]` placeholder,
  404 page.
- Zod catalog schema and 20 seed entries.
- `README.md`, `AGENTS.md`, `PLAN.md`, `DESIGN.md`, `docs/ARCHITECTURE.md`.
- `.nvmrc`, `.editorconfig`, `.gitignore`.

**Exit criteria**

- [x] `npm install --include=dev && npm run verify` passes from a clean clone.
- [x] `npm run dev` serves the shell locally at `http://localhost:3000`.
- [x] `npm run build` writes static HTML to `out/` with no server runtime.
- [x] Every catalog slug builds as a static placeholder at `/t/<slug>` (`out/t/<slug>.html`).
- [x] The home shell renders at 360px and 1280px with no horizontal overflow.
- [x] No literal colour value exists outside `src/styles/tokens.css`; the guardrail test enforces it.
- [x] Every required token in `DESIGN.md` exists in `tokens.css`.
- [x] `data/alternatives.json` validates against `src/lib/schema.ts`.
- [x] All 20 seed entries have at least one replacement and a unique slug, name, and URL.
- [x] The repository requires no runtime service, API key, or paid plan.

## M1 — Dataset and validation

**Status:** In progress.

**Outcome:** The catalog is large enough to be useful and every entry can be trusted.

**Scope**

- Expand the catalog to at least 30 entries across at least 10 categories.
- Add tests for count, category coverage, allowed price format, and required fields.
- Add a catalog report for schema violations, duplicates, provenance, staleness, thin coverage, and
  dead outbound links, with a Markdown artifact from CI.
- Add a GitHub Actions workflow that runs `npm ci --include=dev`, the verify gate, and the e2e
  smoke on every pull request and on `main` and `dev`.
- Document the editorial review checklist for a new entry.

**Exit criteria**

- [ ] `data/alternatives.json` contains at least 30 items and covers at least 10 categories.
- [ ] Each item has a unique slug, name, and URL; at least one replacement; a valid category; at
      least one platform; a tagline of 20–140 characters.
- [ ] Every `price` matches an allowed format and does not use an approximation without `from`.
- [ ] Every entry's `url` resolves to the project's official site, and the price was checked against
      the vendor's public list price during review.
- [x] `npm run data:validate` passes locally and in CI.
- [x] `npm run data:check` fails on schema violations, duplicate slugs, or missing provenance, and
      names the offending entry and field.
- [x] `npm run data:links` reports dead outbound URLs and fails above five dead links; entries not
      verified in 180 days appear in the staleness report.
- [x] The `links` workflow appends the Markdown catalog report to the step summary and uploads it
      as an artifact.
- [x] CI runs on every pull request and fails when lint, typecheck, unit tests, or build fail.
- [ ] The README example and the `AGENTS.md` field table match the schema.
- [ ] No generated file is committed by the workflow.

**Depends on:** M0.

## M2 — Search and filters

**Status:** Planned.

**Outcome:** A visitor can find a replacement by name, what it replaces, category, or platform
without loading the whole list mentally.

**Scope**

- Build a search index from the catalog at build time.
- Client-side text search over name, tagline, and replacement names, normalised for case and
  diacritics.
- Category and platform filters that compose with the text query.
- Result count, a clear-all action, and a useful no-results state.
- Query state in the URL so a search can be shared and survives reload.
- Full keyboard operation and visible focus.
- Progressive enhancement: the static catalog remains complete without JavaScript.

**Exit criteria**

- [ ] The index is generated from `data/alternatives.json` at build time; no network request is made.
- [ ] Searching `photoshop` returns GIMP; searching `figma` returns Penpot.
- [ ] Category and platform filters compose with text search, and the displayed count matches the
      rendered rows.
- [ ] Query and filters are encoded in the URL (`?q=`, `?category=`, `?platform=`) and restored on
      load.
- [ ] Clear-all resets the query, filters, URL, and result count.
- [ ] Every control is reachable and operable by keyboard, with a visible focus state and a label.
- [ ] With JavaScript disabled, the full catalog is still present and readable.
- [ ] Unit tests cover normalisation, matching, and filter composition.
- [ ] The search JavaScript is at most 15KB gzipped in the production build.
- [ ] The page works at 360px and 1280px with no horizontal overflow.
- [ ] `npm run verify` passes.

**Depends on:** M1.

## M3 — Detail pages

**Status:** Planned.

**Outcome:** Every paid tool has a stable, shareable page that ranks its free alternatives, and
every alternative has a detail page that explains the swap in full.

**Scope**

- Static route `/t/<slug>` generated for every paid tool and every alternative.
- Paid tool page: product summary, vendor, list price, and its alternatives ordered by the ranking
  engine, with score, licence, platforms, self-hosting, repository activity, last verified date, and
  outbound links.
- Alternative page: name, tagline, category, licence, platforms, every replacement with price,
  official site, source repository, and last verified date.
- Unique document title and meta description per page.
- Canonical URL once the production domain is configured.
- Internal links from the home catalog and search results.
- Unknown slugs return the 404 page; no page is generated for them.

**Exit criteria**

- [ ] The build produces exactly one page per paid tool and per alternative, and the count matches
      the catalog.
- [ ] `out/t/<slug>.html` exists for every published slug.
- [ ] Every paid tool page lists its alternatives in ranking order and shows score, licence,
      platforms, self-hosting, repository activity, last verified date, and outbound links.
- [ ] Every alternative page renders all replacements and prices, licence, platforms, and outbound
      links.
- [ ] Every detail page has a unique `<title>` and meta description.
- [ ] An unknown slug returns HTTP 404 and renders `404.html`.
- [ ] Detail pages prerender their full content; the only page-level client component is the
      comparison picker, and the alternative list is readable without JavaScript.
- [ ] Tests assert page generation and the presence of required fields.
- [ ] Home and search links resolve to the detail page, not directly off-site, for catalog entries.
- [ ] `npm run verify` passes.

**Depends on:** M1, M2.

## M4 — Daily metadata refresh

**Status:** Done.

**Outcome:** Repository activity and licence metadata stay current without a server or a paid API.

**Scope**

- `scripts/refresh.ts` (or `.mjs`) that reads the catalog and fetches public metadata from the
  GitHub REST API for entries with a `repo` URL.
- Generated output in `data/stats.json`, validated by a Zod schema.
- GitHub Actions workflow on a daily cron and `workflow_dispatch`, using the default
  `GITHUB_TOKEN`.
- Commit only when the generated file changes.
- Offline fixture mode so tests and local runs never need the network.
- Failure handling: rate limits, 404s, archived repositories, and malformed responses.

**Exit criteria**

- [x] `data/stats.json` has a schema, is validated, and records `fetchedAt` plus per-slug metadata.
- [x] `npm run refresh -- --offline` produces a valid stats file from committed fixtures.
- [x] Tests mock `fetch`; no test calls the network.
- [x] The workflow runs daily and on `workflow_dispatch`, and uses no secret beyond `GITHUB_TOKEN`.
- [x] The workflow commits only when `data/stats.json` changes.
- [x] A failed refresh leaves the previous stats file intact and does not fail the site build.
- [x] A 403/429 rate-limit response, a 404, and an archived repository are each handled and tested.
- [x] The production build reads only local files; it makes no network request.
- [x] README and `docs/ARCHITECTURE.md` describe the final pipeline accurately.
- [x] `npm run verify` passes.

**Depends on:** M1.

## M5 — Ranking

**Status:** In progress.

**Outcome:** The default order of the catalog and search results is useful, explainable, and stable.

**Scope**

- A pure ranking function with documented inputs and weights.
- Five weighted factors: licence openness and self-hostability (25), project activity from
  `data/stats.json` (25), community traction from GitHub stars (20), curated feature-tag coverage
  against the paid tool (20), and cost or free-tier completeness (10).
- Weights live in `src/lib/ranking.config.ts`; no other file hard-codes a weight.
- Deterministic output with an alphabetical tie-break.
- Missing data is excluded, the remaining weights renormalise so the total still spans 0-100, and
  the breakdown names the unavailable factors; ranking never fails a build.
- Coverage is a live signal: every paid tool declares 2-8 curated `capabilities` and every
  alternative declares a non-empty `covers` subset, so every catalog entry receives a coverage score
  instead of `unavailable`.
- The build merges `data/alternatives.json` with `data/stats.json` when present; no runtime fetch.

**Exit criteria**

- [ ] The ranking inputs, weights, and tie-break rules are documented in `docs/ARCHITECTURE.md`.
- [x] Every paid tool declares 2-8 capabilities and every alternative declares a non-empty `covers`
      subset of the capabilities of the paid tools it replaces.
- [x] Ranking the full catalog yields a non-`unavailable` coverage factor for all 122 alternatives.
- [x] A test with two alternatives that differ only in coverage yields different totals and the
      documented order.
- [ ] The function is pure: no network, clock, randomness, or environment reads.
- [ ] Unit tests cover each signal, missing stats, and the alphabetical tie-break.
- [ ] Running the function twice on the same input returns the same order.
- [ ] The catalog and default search order use the ranking; alphabetical order remains available.
- [ ] A repository without stats ranks without throwing and without a zero-division or NaN score.
- [ ] `npm run verify` passes.

**Depends on:** M1, M4.

## M6 — Deploy

**Status:** Planned.

**Outcome:** The site is live on a free static host, deploys from `main`, and gives every pull
request a preview.

**Scope**

- Static deploy target: Cloudflare Pages free tier (any free static host is acceptable if the gate
  is met).
- Production deploy from `main`; preview deploy per pull request.
- CI gate: `npm run verify` must pass before deploy.
- Sitemap and `robots.txt` generated at build time.
- Post-deploy smoke check.
- Rollback procedure.

**Exit criteria**

- [ ] The production URL serves over HTTPS and returns HTTP 200 for `/` and one detail page.
- [ ] Every push to `main` that passes `npm run verify` deploys automatically.
- [ ] Every pull request gets a preview URL.
- [ ] A failing `npm run verify` blocks deployment.
- [ ] Lighthouse scores are at least 95 for performance, accessibility, best practices, and SEO on
      the home page and a detail page at mobile width.
- [ ] The shell ships only the theme toggle as a client component; search stays within its 15KB
      gzip budget on top of the Next.js framework runtime.
- [ ] The deployed site works with JavaScript disabled for every route.
- [ ] `robots.txt` and `sitemap.xml` are present and reference the production domain.
- [ ] The smoke check fails the deploy when the home page title or catalog count is wrong.
- [ ] Rollback is documented and tested by redeploying the previous successful commit.
- [ ] The host configuration uses only the free tier; no paid add-on is enabled.
- [ ] `npm run verify` passes.

**Depends on:** M2, M3, M4, M5.

## Non-goals

These are deliberately out of scope unless a future ticket changes the constraint gate:

- User accounts, comments, reviews, ratings, or any user-generated content.
- Affiliate links, sponsored placement, or paid submissions.
- A CMS, database, server endpoint, or SSR adapter.
- Hosted search (Algolia, Typesense Cloud, or similar).
- Runtime API calls, including at build time for the deployed site.
- Analytics, session replay, pixels, or third-party scripts.
- Mobile or desktop applications.
- Personalised recommendations or behavioural profiles.

## Risks and mitigations

| Risk                                     | Mitigation                                                                                |
| ---------------------------------------- | ----------------------------------------------------------------------------------------- |
| Prices go stale                          | Prices are editorial and reviewed by hand; the refreshed stats never overwrite them       |
| GitHub API outage or rate limit          | Keep the last committed stats; never block the build; surface the failure in the workflow |
| A licence or product changes             | Treat licence changes as editorial review, not automatic overwrites                       |
| Free-tier limits change                  | Keep the output static and portable; no provider-specific runtime                         |
| Next.js or Node security advisory        | Run `npm audit`; bump the pin and `.nvmrc` together; rerun `npm run verify`               |
| Data quality drops as the catalog grows  | Schema tests, CI, and the editorial checklist in M1                                       |
| A feature quietly adds a paid dependency | Constraint gate in every milestone review; dependency note in every PR                    |

## Definition of done for a milestone

- All exit criteria are checked.
- `npm run verify` passes in a clean checkout.
- New behaviour has tests; new rules have guardrails.
- `README.md`, `AGENTS.md`, `DESIGN.md`, or `docs/ARCHITECTURE.md` is updated where the change
  affects them.
- The constraint gate holds.
- Commits follow the conventions in `AGENTS.md` and reference the ticket.
