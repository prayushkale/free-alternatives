# Architecture

## Goals

- Ship a useful index with zero hosting cost and zero runtime cost.
- Keep one reviewed source of truth for catalog data.
- Make the build reproducible: the same commit produces the same static files, with no network
  dependency.
- Keep the client small. The shell adds the theme toggle; search and the comparison picker are
  page-level. Every feature must justify each kilobyte it adds on top of the Next.js runtime.
- Make every architectural exception visible in this document and in `PLAN.md`.

## Runtime model

The deployed artifact is a directory of static files. There is no application server, database,
background worker, or runtime API call.

```text
┌────────────────────┐        ┌────────────────────┐        ┌────────────────────┐
│ Repository         │        │ CI / GitHub Actions │        │ Static host (CDN)  │
│ data/alternatives  │───────▶│ verify → build      │───────▶│ out/ HTML, CSS, JS │
│ src/, tests/       │        │ typecheck + test    │        │ no server process  │
└─────────┬──────────┘        └──────────┬─────────┘        └────────────────────┘
          │                              │
          │ daily cron (M4)              │ public metadata
          ▼                              ▼
┌────────────────────┐        ┌────────────────────┐
│ data/stats.json    │◀───────│ GitHub REST API    │
│ generated, commit  │        │ public repo data   │
└────────────────────┘        └────────────────────┘
```

The browser receives HTML, CSS, self-hosted font files, and — only after M2 — one small search
script. It receives no cookies, analytics, or third-party requests.

## Rendering

- Next.js 16 App Router with `output: 'export'`. There is no server adapter and there must not be
  one; `next build` writes static HTML to `out/`.
- Pages are rendered at build time. Every route is a server component; the only client components
  are the header's theme toggle, the home search combobox, and the paid tool page's comparison
  picker and sort/filter browser.
- `src/app/layout.tsx` owns the document, metadata, font imports, the global stylesheet import, and
  the blocking theme initialisation script.
- `src/styles/tokens.css` declares the design tokens. Non-colour tokens live in a Tailwind `@theme`
  block; semantic colour tokens resolve per theme on `:root` and `[data-theme='dark']` and are
  exposed to Tailwind through `@theme`, so colour, type, spacing, and radius are both custom
  properties and Tailwind utilities (`bg-surface`, `text-text`).
- Next.js ships a React runtime with every page, so the shell is not zero-JS. The theme toggle is
  its only shell client component; search and comparison are page-level. Search and the comparison
  picker must leave the static catalog readable without JavaScript.
- Fonts are bundled from `@fontsource*` packages at build time. No font CDN is contacted at runtime.

## Theming

The site follows the OS colour scheme by default and remembers an explicit choice.

1. `src/lib/theme.ts` owns the three-state preference (`system`, `light`, `dark`), the
   `free-alternatives.theme` storage key, the resolution rules, and the first-paint script. It has
   no network or framework dependency.
2. `ThemeScript` renders a blocking inline script in the document head. The script reads the stored
   preference and `prefers-color-scheme`, resolves the theme, and sets `data-theme` on `<html>`
   before the body is painted. A stored dark choice therefore paints dark on the first frame.
3. `ThemeToggle` is a client component in the header on every route. It cycles the preference,
   writes it to `localStorage`, applies the resolved theme immediately, and while the preference is
   `system` listens for `prefers-color-scheme` changes. It exposes the current state through its
   accessible name and announces changes in a polite live region.
4. `<html>` renders `data-theme="light"` so a browser without JavaScript keeps the light theme and
   every page remains readable. `suppressHydrationWarning` covers the pre-hydration attribute change.
5. The stored value is the visitor's own preference. It is never sent anywhere, and the site uses no
   other browser storage.

## Data flow

### Curated catalog

`data/alternatives.json` is the canonical, human-edited data source. It holds two linked
collections, `paidTools` and `alternatives`, and its shape is defined once in `src/lib/schema.ts`
with Zod and reused by tests and the build. The schema also enforces the cross-references and the
required `sourceUrl` and `verifiedAt` provenance fields on every alternative.

Capability tags are curated editorial fields. Every paid tool declares 2–8 unique kebab-case
`capabilities`, and every alternative declares the `covers` tags it implements. Every `covers` value
must be declared by at least one paid tool in that alternative's `replaces`, so the schema rejects an
orphan tag. The schema keeps both fields optional so the catalog can validate while tags are being
curated, but the committed catalog populates them on every entry: coverage is therefore a live
signal for the full catalog rather than a missing one.

`src/lib/catalog.ts` imports the JSON, parses it at module initialisation, and exports typed
helpers plus a resolved view in which each alternative carries its derived category and full
paid-tool records. Because the parse happens during the build, invalid data fails the build instead
of producing a page with missing fields. That failure is intentional.

Future detail pages derive their routes from the same parsed catalog, so a catalog entry cannot
silently lack a page.

### Generated stats

`data/stats.json` is generated by `npm run refresh` and committed to the repository. It is never
hand-edited. It contains only machine-checkable repository metadata keyed by slug:

- `status`: `ok`, `error`, or `skipped`
- `stars`
- `pushedAt`, the last push time
- `archived`
- detected licence identifier
- the latest release tag and publish date, or `null` when the repository has no release
- a per-slug reason for entries that were skipped or could not be read
- a top-level `fetchedAt` timestamp

Only repositories hosted on `github.com` are queried. An entry on GitLab, KDE Invent, or another
host is recorded as skipped with its original repo URL preserved.

Editorial fields — name, description, vendor, price, licence label, category — are never written by
the refresh. Prices and licences are reviewed by hand because a machine cannot decide whether a
price is still the vendor's public list price. `fetchedAt` advances only when the repository data
changed, so a run that finds nothing new leaves the file untouched.

### Merge at build time

Once ranking (M5) consumes them, the build will read `data/alternatives.json` and, when present,
`data/stats.json`, and pages will receive the merged view. Today the stats file is generated,
validated, and committed, while pages render the curated catalog only. The deployed site never
fetches either file from an API.

If `data/stats.json` is absent or older than the current catalog, the build still succeeds. Pages
render curated data only, and ranking (M5) excludes the factors that need the missing data and
renormalises over the rest.

## Build pipeline

`npm run verify` is the gate:

1. `next typegen` generates route types, then `tsc --noEmit` validates TypeScript.
2. ESLint checks the app, components, and scripts with `eslint-config-next`.
3. Vitest validates the catalog, design-token guardrails, and future pure logic.
4. `next build` renders the static site and writes `out/`.

The build repeats schema validation even though tests already passed, so a direct `npm run build`
cannot produce invalid output. The build makes no network requests: all inputs are local files.

`.github/workflows/ci.yml` runs the gate on every pull request and on every push to `main` and
`dev`. It splits the work into a `verify` job (lint, typecheck, catalog validation, catalog quality,
unit tests, build) and an `e2e` job (Playwright smoke over the built site). Both are required checks,
so a failure in either blocks the merge. The workflow caches `node_modules` keyed by
`package.json`, `package-lock.json`, and `.nvmrc`; an exact cache hit skips `npm ci --include=dev`.
Playwright browsers are cached separately.

`.github/workflows/links.yml` runs the outbound link sweep daily at 07:00 UTC and on
`workflow_dispatch`, never on a pull request: a ~235-host external sweep is too flaky to gate
unrelated merges. It fails when more than five URLs are dead, appends the Markdown report to the
workflow step summary, and uploads it as an artifact. `docs/CI.md` records the job layout, cache
keys, and branch protection setup.

Deployment (M6) runs only after the gate passes: `.github/workflows/deploy.yml` runs
`npm run verify` and then uploads the resulting `out/` to Cloudflare Pages.

## Free-tier architecture

| Concern           | Decision                                                   | Cost                     |
| ----------------- | ---------------------------------------------------------- | ------------------------ |
| Hosting           | Static files on a free CDN tier (target: Cloudflare Pages) | Free tier                |
| CI                | GitHub Actions on the repository                           | No provisioned paid plan |
| Scheduled refresh | GitHub Actions `schedule` + `workflow_dispatch`            | No provisioned paid plan |
| Metadata source   | Public GitHub REST API with the workflow's `GITHUB_TOKEN`  | Free API quota           |
| Search            | Index built at build time, filtered in the browser         | No hosted search         |
| Data store        | Git repository                                             | No database              |
| Fonts             | Self-hosted Fontsource files                               | No font CDN              |

The project does not provision a paid service. If a free tier changes, the output remains portable
static files that can move to another free host without a code change.

## Search (M2)

Search is a build-time index plus a browser-side matcher. It calls no search service.

1. `buildSearchIndex` in `src/lib/search.ts` runs during the static build from
   `data/alternatives.json`. It produces one compact document per alternative: name, tagline,
   category, licence, platforms, replacement product names, and each replacement's documented
   aliases.
2. The page inlines that index into the static output. No search asset, endpoint, or query is
   fetched at runtime.
3. `searchAlternatives` normalises case, diacritics, and punctuation, then scores name, alias,
   replacement, category, and description fields, plus a space-stripped form of each so
   `davinciresolve` still finds DaVinci Resolve. Tokens shorter than three characters must match
   exactly; three-character tokens tolerate one edit and longer tokens two. Adjacent transpositions
   count as a single edit, so `gmip` still finds GIMP.
4. When no tool matches, `suggestAlternatives` offers the nearest relaxed matches and the panel
   lists category links. The state is never an empty screen.
5. The matcher is implemented in the repository rather than as a Fuse.js dependency so it stays
   inside the 15KB gzip search budget.
6. Category and platform filters and `?q=` URL state arrive later in M2. The complete catalog is
   present in the HTML, so the page is still a usable index without JavaScript.

No search query leaves the browser. There is no analytics event, no server request, and no profile.

## Detail pages (M3)

`src/app/t/[slug]/page.tsx` generates one route per paid tool and one per alternative via
`generateStaticParams`, which reads the parsed catalog through `src/lib/routes.ts`. Both slugs are
permanent URL contracts documented in `AGENTS.md`; unknown slugs are not generated
(`dynamicParams = false`) and fall through to the static 404 page. The paid tool page adds two
page-level client components: `AlternativeComparison` for the comparison picker and table, and
`AlternativeBrowser` for sorting, filtering, and the per-card score breakdown. The page and every
card are still prerendered HTML and remain readable without JavaScript.

- **Paid tool page.** Shows the product summary, vendor, and public list price, then every
  alternative that replaces it. Alternatives are ordered by `src/lib/ranking.ts` through
  `rankedAlternativesFor` in `src/lib/detail.ts`. Each card carries the ranking score, licence,
  platforms, self-hostable status, last release or commit date, last verified date, and outbound
  links to the project site, repository, verification source, and issue tracker where one can be
  derived.
- **Alternative page.** Shows the free tool's own metadata and repository activity, then links each
  paid product it replaces to that product's ranked-alternatives page.

`src/lib/detail.ts` composes ranking inputs from the catalog and, when present, `data/stats.json`.
`src/lib/repository-stats.ts` is an optional loader: when the generated stats file is absent the
build still succeeds, activity and traction are unavailable, the ranking engine renormalises over
the remaining factors, and a card reads "Not available" instead of inventing a date. The build reads
only local files and makes no network request.

### Comparison

The picker on a paid tool page holds at most three alternatives and the table below it aligns the
same attributes in rows. The state is the URL: `?compare=<slug>,<slug>`, written with
`history.replaceState` and read through `useSyncExternalStore`, so a reload restores the selection
and the table.

- `src/lib/compare.ts` is pure and imports no catalog or browser API. It owns the limit, the URL
  parsing, the toggle, the row model, and the best-value rule.
- `src/lib/compare-data.ts` maps the ranked alternatives into the small serialisable shape the
  client component receives, so the full catalog is not duplicated into the client bundle.
- A row is marked best only when every selected tool has a comparable number for it and the values
  are not all equal. Missing repository metadata renders as "Unknown" rather than an empty cell.
- `src/components/AlternativeComparison.tsx` is the page-level client component. The cards are
  passed through as prerendered children, so the static page and the alternative list do not depend
  on JavaScript.

### Sorting and filtering

Each ranked alternative card carries an expandable "Why this rank" panel built from the ranking
breakdown: the five factor scores in points, their effective weights after renormalisation, and the
reason for each. It uses a native `<details>` element, so it expands without JavaScript.

Above the list, `src/components/AlternativeBrowser.tsx` renders the sort and filter controls. The
state is the URL, written with `history.replaceState` and read through the shared
`src/components/useLocationSearch.ts` store, so a reload or a shared link restores the same view.

- `src/lib/browse.ts` is pure and imports no catalog or browser API. It owns the sort keys, the
  filter state, query parsing and serialisation, and the AND filter rule. The platform and pricing
  lists come from `src/lib/filter-values.ts` and the licence groups from
  `src/lib/license-groups.ts`; both modules have no runtime dependency, so the client bundle never
  pulls Zod or the ranking engine in through this path.
- Filters are `?platform=`, `?license=`, `?self-hosted=`, and `?pricing=`. Platforms and pricing
  accept comma-separated values, which are ORed inside the group; groups combine with AND. Licence
  filters use the ranking licence groups.
- The sort is `?sort=overall|activity|popularity|license`; `overall` is the default and is omitted
  from the URL. Activity and popularity sort on their ranking factor ratios and fall back to the
  overall score when repository metadata is missing. The licence sort groups by licence type and
  then licence name, so equivalent licences sit together.
- A combination with no matches renders a reset action that clears every filter while keeping the
  chosen sort.

## Category browse pages

`src/app/c/[category]/page.tsx` generates one route per populated category at `/c/<category>`.
`src/lib/categories.ts` resolves each listing from the parsed catalog: the paid tools in the
category, alphabetical by name, each with the number of alternatives that replace it, plus the
distinct alternative count for the category and the sibling category links. Empty categories are
filtered out of `generateStaticParams`, and `dynamicParams = false` means an unknown or empty
category falls through to the static 404 page.

The category index is linked from the home page and from the kicker on both tool page variants. The
route adds no client component: the tool list and sibling links are prerendered HTML.

## Ranking (M5)

`src/lib/ranking.ts` is a pure scoring engine. It takes every input as an argument — including the
`asOf` date — so it cannot read the clock, the network, or the environment. The same input always
produces the same score and the same ordering.

Five factors make up the 0–100 score:

| Factor   | Weight | Signal                                                                                          |
| -------- | ------ | ----------------------------------------------------------------------------------------------- |
| Openness | 25     | Licence class (open, source-available, free tier, proprietary, unknown) and self-hosting        |
| Activity | 25     | Days since the latest push or release in `data/stats.json`; full credit at 90, zero at 730      |
| Traction | 20     | GitHub stars, log-scaled against a 50,000-star cap                                              |
| Coverage | 20     | Share of the replaced paid tools' declared `capabilities` that the alternative's `covers` lists |
| Cost     | 10     | Pricing model: free, open-core, paid-support, freemium                                          |

Every weight and tuning value lives in `src/lib/ranking.config.ts`; changing a weight changes the
score and the order without touching the engine or any component. `scoreAlternative` returns the
total plus a `breakdown` array with the factor, an `available` flag, the effective weight, the
clamped ratio, the earned points, and a human-readable reason. The total is the sum of the emitted
factor points with no further rounding, so a consumer that adds up the breakdown gets exactly the
reported score.

Coverage comes from the curated tags rather than a feature checklist:

```text
coverage = |covers ∩ capabilities| / |capabilities|
```

`capabilities` is the deduplicated union of the capabilities declared by every paid tool the
alternative replaces. The ratio is clamped to 0–1, so an alternative that covers every declared
capability earns the full 20 points and a narrower lookalike earns proportionally fewer. The
committed catalog declares 2–8 capabilities on every paid tool and a non-empty `covers` subset on
every alternative, so coverage is available for all 122 alternatives; a difference in coverage
alone changes the total and therefore the order.

Missing data is tracked, not neutralised. When a factor has no data — no `data/stats.json` record
for activity and traction, or no curated `covers`/`capabilities` tags for coverage — it is returned
with `available: false`, a zero weight, zero points, and a reason that names the missing data. The
remaining factors keep their relative weights but renormalise to fill 100, so the weights shown are
the effective normalised weights, the total still spans 0–100, and the breakdown still sums to the
total. An entry that is missing every optional signal is scored only on openness and cost; the
breakdown names the unavailable factors so a consumer can render "not enough data" instead of a
fabricated score.

An unclassifiable licence is handled the same way inside the openness factor: the licence share has
no data, so it is excluded and the self-hostability share carries the whole factor. No factor ever
invents a mid-scale value for input it does not have.

Archived repositories are capped at 25% of activity and 50% of traction. Ties break by name and then
by slug, so the order is stable.

Coverage is live in the committed catalog. Activity and traction are live for the GitHub-hosted
entries in the committed `data/stats.json`; they stay unavailable for entries whose repository is not
on GitHub or that have no repository URL, and those scores reduce to the curated signals that do
exist. That is expected, not a bug: a ranking that shows only what it measured beats one padded with
a constant.

Stars are a traction signal, not a fitness signal: the cap and the other four factors keep a popular
but closed or stale project from outranking an open, maintained one. `data/stats.json` is optional;
the build and the engine work without it. The curated `capabilities` and `covers` tags are part of
the committed catalog, so coverage does not depend on an external file.

## Refresh pipeline (M4)

`scripts/refresh.ts` is the CLI behind `npm run refresh`; `src/lib/refresh.ts` holds the fetch and
validation logic, and `src/lib/stats.ts` defines the stats shape. The scheduled workflow:

1. Checks out the repository and installs dependencies with `npm ci --include=dev`.
2. Runs `npm run refresh`, which reads and validates the local catalog.
3. For each entry whose `repo` URL is hosted on `github.com`, requests
   `GET /repos/{owner}/{repo}` and `GET /repos/{owner}/{repo}/releases/latest` from the GitHub REST
   API with `Authorization: Bearer $GITHUB_TOKEN` and a descriptive `User-Agent`. Repositories on
   another host are recorded as skipped.
4. Normalises stars, detected licence, last push, archived state, and the latest release into the
   stats shape.
5. Validates the full stats object with Zod and writes `data/stats.json` atomically, only when the
   repository data changed.
6. Runs `npm run data:validate`, then commits `data/stats.json` only when it changed, using the
   workflow bot identity.
7. GitHub does not start `push`-triggered workflows for a commit pushed with the workflow's
   `GITHUB_TOKEN`, so `ci.yml` and `deploy.yml` do not run for the push itself. When the commit
   changed the file on `main`, the workflow dispatches `deploy.yml` with `gh workflow run` using the
   same token; `workflow_dispatch` is exempt from that recursion rule, so the deploy starts against
   the new `main` head and publishes the refreshed stats. A no-op run dispatches nothing.

Failure rules:

- A 403 or 429 rate limit is retried with backoff, honouring `Retry-After` and `X-RateLimit-Reset`.
  When the reset is beyond the allowed wait, or the attempts are exhausted, the run aborts without
  writing.
- An authentication failure aborts without writing. That covers a 401 and a 403 that is not a rate
  limit, such as a token without the permissions the request needs.
- A run in which every repository request fails — no `ok` entry and at least one `error`, for
  example a network failure that survives retries — aborts without writing. A systemic GitHub
  outage cannot replace good metadata with per-slug errors on the default branch.
- A malformed payload aborts the run without writing. Invalid fetched data never reaches `main`.
- A 404 is recorded as a per-slug error, and a 5xx that survives retries as a per-slug failure;
  other entries still refresh. An archived repository is valid data and is recorded with
  `archived: true`.
- A run that finds identical metadata leaves the file untouched, so `fetchedAt` only advances on a
  real change and no empty commit is made.
- The site build never depends on the refresh succeeding.
- The workflow uses `GITHUB_TOKEN` only. No custom secret is created.

Offline mode (`--offline`) reads `fixtures/refresh/github.json`, so tests and local runs never touch
the network. GitHub repositories without a fixture are recorded as skipped.

## Deployment (M6)

Cloudflare Pages free tier hosts the static export at
`https://freealternatives.prayush.dev`; the build stays host-agnostic.

- Build command: `npm run verify`; output directory: `out/`. The deploy uploads the directory that
  the same command built, so the gate and the published artifact cannot diverge.
- Production deploys from `main`; pull requests get branch-alias preview URLs and a comment on the
  pull request. Fork pull requests skip the deploy because they do not receive repository secrets.
- Production also deploys on a `workflow_dispatch` on `main`, which is how the refresh workflow
  publishes a stats commit that its own `GITHUB_TOKEN` cannot turn into a `push` run.
- `wrangler.toml` records the Pages project name and output directory. Credentials come from the
  `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets and are never committed.
- HTTPS is terminated at Cloudflare's edge with an automatically managed certificate. The custom
  domain is a proxied CNAME to `free-alternatives.pages.dev`, created when the domain is attached to
  the project.
- Rollback is a dashboard rollback to a previous deployment, or a revert commit on `main`; no
  database migration is involved.
- Still outstanding for M6: immutable caching rules for hashed assets and the post-deploy smoke
  check.

## Discoverability

`src/lib/site.ts` holds the production origin. Every canonical URL, OpenGraph URL, sitemap entry,
and JSON-LD URL is composed from it, so preview deployments still point search engines at
production. The site stays host-agnostic apart from that one constant.

- Each tool and category page returns metadata from `src/lib/seo.ts`: a unique title and
  description, a canonical path, OpenGraph (`website`) tags, and a Twitter summary card.
  `metadataBase` in the root layout turns those relative paths into absolute URLs.
- `src/app/sitemap.ts` writes `out/sitemap.xml` at build time from the same route params the pages
  use, so a published page cannot be missing from the sitemap. `src/app/robots.ts` writes
  `out/robots.txt` and points at it.
- `src/lib/structured-data.ts` builds the JSON-LD: `SoftwareApplication` for an alternative page and
  `ItemList` for a paid tool or category page. The `JsonLd` component serialises it with `<` escaped
  so no catalog value can close the script element. The JSON-LD URLs are absolute.

## Security and privacy

- No user input is stored or executed. Search parameters are rendered as text, never as HTML.
- React escapes interpolated content. Do not introduce `dangerouslySetInnerHTML` with catalog or
  stats values. The one exception is JSON-LD, which must be raw JSON inside a script element;
  `serializeJsonLd` escapes `<` so a catalog value cannot close the script.
- `GITHUB_TOKEN` exists only inside the refresh workflow. It is never exposed to the client.
- No analytics, cookies, pixels, session replay, or third-party scripts. The only browser storage is
  the theme preference in `localStorage`, read and written locally.
- Outbound links are ordinary links; there is no affiliate redirect layer.
- Dependencies are installed from the lockfile and audited. The production surface is static HTML,
  CSS, fonts, the theme toggle, the search module, and the comparison picker.
- A future Content Security Policy can be added at the host. It must allow the self-hosted assets
  and nothing external.

## Performance budgets

| Surface                       | Budget                                                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Shell client JavaScript       | One theme toggle; otherwise only the Next.js framework runtime                                                     |
| Search client JavaScript (M2) | 15KB gzip maximum                                                                                                  |
| App-owned client JavaScript   | 20KB gzip maximum (theme toggle, search, comparison, sort/filter browser), excluding the Next.js framework runtime |
| Home HTML + CSS               | Keep under 50KB gzip                                                                                               |
| Fonts                         | Self-hosted, `font-display: swap`, latin subsets first                                                             |
| Images                        | No decorative raster images in the shell; optimise any future media                                                |

The shell uses fluid type and a single-column layout, so it needs no responsive JavaScript.

Measured on the production build, a paid tool page and the home page load the same framework
chunks. `AlternativeBrowser` adds one chunk of about 5.4KB gzip, for a tool-page total of about
184.3KB gzip against about 182.0KB on home, so the app-owned delta stays inside the 20KB budget.
Keep the platform and pricing lists in `src/lib/filter-values.ts` and the licence groups in
`src/lib/license-groups.ts`: importing `src/lib/schema.ts` from a client component would ship Zod,
and importing `src/lib/ranking.ts` would ship the ranking engine and its config.

## Decisions

| Decision          | Choice                     | Alternatives considered                | Why                                                                                    |
| ----------------- | -------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------- |
| Framework         | Next.js static export      | Astro static, Eleventy                 | One framework for routes and React components; `output: 'export'` keeps hosting static |
| Data store        | Committed JSON             | SQLite, CMS, Google Sheets             | Reviewable in a PR, free, no runtime                                                   |
| Search            | Client-side index          | Algolia, Typesense Cloud               | No paid service, no query leaves the browser                                           |
| Refresh scheduler | GitHub Actions cron        | Paid cron service, serverless function | Free within the repository, token already available                                    |
| Analytics         | None                       | Plausible Cloud, GA4                   | Privacy and cost constraint; not needed to run the site                                |
| Fonts             | Fontsource packages        | Google Fonts CDN                       | No third-party runtime request; deterministic build                                    |
| Styling           | Tailwind theme over tokens | CSS-in-JS, plain utility classes       | Tokens stay inspectable custom properties and become utilities                         |
| Next.js version   | `^16.4.3`                  | Exact pin                              | Static export is stable; the lockfile pins the resolved build                          |

## Failure modes

| Failure                        | Behaviour                                                                       |
| ------------------------------ | ------------------------------------------------------------------------------- |
| Invalid catalog JSON           | Build fails; no invalid page is published                                       |
| Dead outbound link             | Daily link workflow fails above five dead URLs; the report names entry/field    |
| Catalog entry older than 180d  | Catalog report warns; the build still succeeds                                  |
| Missing `data/stats.json`      | Build succeeds with curated fields; ranking renormalises over available factors |
| Refresh rate limit             | Retried with backoff; no write if still limited; stats stay intact              |
| Every repository request fails | Refresh aborts without writing; previous stats stay; job fails                  |
| Malformed GitHub payload       | Refresh aborts without writing; previous stats stay; job fails                  |
| One repository 404             | Per-slug error recorded; other entries refresh                                  |
| No metadata changes            | Stats file untouched; workflow makes no commit                                  |
| Static host incident           | Recovery is a redeploy of the same immutable artifact                           |
| Stale price or licence         | Editorial review catches it; the refresh never guesses                          |

## Changing the architecture

Architecture changes are allowed only with the constraint gate in `PLAN.md`. Update this document,
`PLAN.md`, and — if the data shape or commands change — `AGENTS.md` and the schema tests in the same
change. An unrecorded architectural dependency on a paid service is a defect, not a shortcut.
