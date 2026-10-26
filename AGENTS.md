# AGENTS.md

This is the operating manual for anyone — human or AI — changing this repository. A clean clone can
be installed, run, tested, and changed using only this file.

## First 60 seconds

```bash
nvm use                       # Node 22 (pinned in .nvmrc)
npm install
npm run dev                   # http://localhost:3000
```

Then, in a second terminal:

```bash
npm run verify                # typecheck + lint + test + production build
```

If `npm install` skips the checker or test packages, your environment is omitting dev dependencies.
This happens when `NODE_ENV=production` or `npm config get omit` returns `dev`. Install them
explicitly with `npm install --include=dev`. For a locked install use `npm ci` (again with
`--include=dev` when needed).

## What this project is

A static index of free and open-source tools that replace paid software. Each catalog entry pairs a
free tool with the paid product it replaces, that product's list price, the licence, platforms, and
links. The home page renders the index and a cross-reference ledger.

## Non-negotiable constraints

1. **Free to host and free to run.** The built output is static HTML/CSS/JS. There is no server,
   database, CMS, hosted search, or paid API at runtime.
2. **Data is committed JSON.** `data/alternatives.json` is the canonical catalog. It is reviewed in
   pull requests and validated before every build.
3. **No accounts, tracking, or affiliate links.** No analytics SDKs, pixels, or third-party scripts.
4. **Design tokens only.** Literal colours live only in `src/styles/tokens.css`. Components use
   semantic tokens (`--color-surface`, `--color-text`, `--color-accent`, …), never a raw palette
   value. Light values live on `:root`; dark values live on `[data-theme='dark']`. Theming is pure
   CSS with no runtime service. `tests/design-tokens.test.ts` enforces this.
5. **Tests before review.** Never request review with a failing `npm run verify`.

If a proposed feature needs a paid service or runtime secret, it is out of scope for this project.

## Stack

| Layer       | Choice                                      | Why                                                         |
| ----------- | ------------------------------------------- | ----------------------------------------------------------- |
| Runtime     | Node.js 22 LTS, npm 9.6.5+                  | Required by Next.js 16; `.nvmrc` pins 22.23.4               |
| Framework   | Next.js 16 App Router, `output: 'export'`   | Static HTML at build time; no request-time server features  |
| Language    | TypeScript 5.9, strict                      | Type safety across components, data, and scripts            |
| Validation  | Zod 4                                       | One schema used by tests and by the build                   |
| Styling     | Tailwind 4 theme over CSS custom properties | Tokens are Tailwind utilities and plain custom properties   |
| Fonts       | Self-hosted Fontsource packages             | Newsreader, IBM Plex Sans, IBM Plex Mono; no font CDN       |
| Tests       | Vitest 5                                    | Fast unit tests for data, tokens, and future search/ranking |
| Browser E2E | Playwright 1                                | One headless Chromium smoke path over the built static site |
| Formatting  | Prettier 3                                  | One mechanical style, no debates                            |

`next.config.ts` must keep `output: 'export'`. A Next.js upgrade is only accepted when
`npm run verify` passes, `out/` contains static HTML, and the build emits no server runtime. Next.js
ships a React runtime with every page, so the shell is not zero-JS; the budget and its rationale live
in `docs/ARCHITECTURE.md`.

## Commands

| Command                 | Purpose                                                     |
| ----------------------- | ----------------------------------------------------------- |
| `npm run dev`           | Next.js dev server with hot reload                          |
| `npm run build`         | Static export into `out/`                                   |
| `npm run preview`       | Serve the built `out/` locally                              |
| `npm run typecheck`     | Generate route types, then `tsc --noEmit`                   |
| `npm run lint`          | ESLint with `eslint-config-next`                            |
| `npm test`              | Run all Vitest tests once                                   |
| `npm run test:watch`    | Vitest in watch mode                                        |
| `npm run test:e2e`      | Build the site, serve it, run Playwright headless           |
| `npm run data:validate` | Validate the catalog and generated stats                    |
| `npm run data:check`    | Print the catalog quality report (offline)                  |
| `npm run data:links`    | Check catalog links, then print the report                  |
| `npm run refresh`       | Refresh repository metadata into `data/stats.json`          |
| `npm run format`        | Write Prettier formatting                                   |
| `npm run format:check`  | Verify formatting                                           |
| `npm run verify`        | `typecheck` + `lint` + `test` + `build`; definition of done |

`npm run test:e2e` builds the static site, starts `serve out` on port 4173, and runs the Playwright
smoke spec in headless Chromium. Install the browser once per machine (and in CI) with
`npx playwright install --with-deps chromium`. Set `CI=1` locally to exercise the CI configuration
(one worker, retries, GitHub reporter). No display server is required.

`npm run refresh` fetches GitHub repository metadata into `data/stats.json`. It reads
`data/alternatives.json` and never writes it. Add `--offline` to replay the committed fixtures in
`fixtures/refresh/github.json`; a live run needs `GITHUB_TOKEN` in the environment.

`.github/workflows/refresh.yml` runs the refresh daily at 06:00 UTC and on `workflow_dispatch`,
using only the workflow's `GITHUB_TOKEN`. It validates the result before committing and commits
`data/stats.json` only when it changed. A changed commit on `main` then dispatches `deploy.yml`,
because a push made with the workflow token cannot start a `push`-triggered workflow; the
`workflow_dispatch` trigger is exempt from that rule.

`.github/workflows/ci.yml` runs the gate on every pull request and on pushes to `main` and `dev`: a
`verify` job (lint, typecheck, catalog validation, catalog quality, unit tests, build) and an `e2e`
job (Playwright smoke). Both are required checks on `dev` and `main`.

`.github/workflows/links.yml` runs the outbound link sweep daily at 07:00 UTC and on
`workflow_dispatch`. It is not a pull request gate: a large external sweep is too flaky to block
unrelated merges. It appends the report to the workflow step summary and uploads it as an artifact.
Keep the workflows, the command table above, and `docs/CI.md` in sync when a script changes.

`.github/workflows/deploy.yml` runs `npm run verify` and then uploads `out/` to the Cloudflare Pages
project `free-alternatives` with Wrangler. Pushes to `main` deploy to production; pull requests get
a branch-alias preview URL and a comment. It needs the `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` repository secrets; see `README.md`.

## Repository map

```text
next.config.ts             Static export config; keep output: 'export'
playwright.config.ts       Headless Playwright config; serves out/ on port 4173
postcss.config.mjs         Tailwind PostCSS plugin
wrangler.toml              Cloudflare Pages project and output directory
.github/workflows/ci.yml   Pull request gate: verify and e2e jobs
.github/workflows/links.yml  Daily outbound link sweep and step-summary report
.github/workflows/deploy.yml  Verify then deploy to Cloudflare Pages
.github/workflows/refresh.yml  Daily metadata refresh and stats commit
fixtures/refresh/github.json  Offline responses for `npm run refresh -- --offline`
scripts/check-catalog.ts   Catalog quality report and outbound link check
scripts/refresh.ts         Refresh CLI; reads the catalog and writes stats
data/alternatives.json     Canonical catalog, hand-edited
data/stats.json            Generated by the daily refresh; never hand-edit
src/app/layout.tsx         HTML document, metadata, fonts, global CSS imports
src/app/page.tsx           Home route
src/app/c/[category]/page.tsx  Category browse route: paid tools alphabetically with alternative counts
src/app/t/[slug]/page.tsx  Tool detail route: paid tool with ranked alternatives, or alternative detail
src/app/not-found.tsx      404 page
src/components/            SiteHeader, SiteFooter, SearchCombobox, ThemeToggle, AlternativeComparison, AlternativeBrowser and their CSS modules
src/components/ThemeScript.tsx  Blocking first-paint theme script for the document head
src/components/useLocationSearch.ts  Shared URL search-state store for client components
src/lib/schema.ts          Zod schema built on the filter lists
src/lib/filter-values.ts   Closed category, platform, and pricing lists (no imports)
src/lib/license-groups.ts  Licence group lists, normaliser, and classifier (no imports)
src/lib/catalog.ts         Parsed catalog, sorting, formatting, category summaries
src/lib/categories.ts      Category listings, static params, labels, and sibling links
src/lib/catalog-check.ts   Catalog quality report and Markdown rendering
src/lib/browse.ts          Sort/filter state, URL serialisation, and ordering (pure)
src/lib/compare.ts         Comparison selection, URL state, and the best-value row model (pure)
src/lib/compare-data.ts    Maps ranked alternatives into the comparison payload
src/lib/detail.ts          Ranked alternatives, activity labels, and detail-page summaries
src/lib/format.ts          Shared date and score formatters (client-safe)
src/lib/repository-stats.ts  Optional loader for data/stats.json
src/lib/link-check.ts      Outbound link checker with timeout, allowlist, and threshold
src/lib/ranking.config.ts  Ranking weights and tuning values; the only source of weights
src/lib/ranking.ts         Pure explainable scoring over five weighted factors
src/lib/routes.ts          Static route params and slug lookup
src/lib/search.ts          Query normalization, matching, and suggestion ranking
src/lib/theme.ts           Theme preference, storage key, resolution, and first-paint script
src/styles/tokens.css      The only file with literal colour values; light/dark semantic tokens
src/styles/base.css        Base typography and shared utilities
tests/                     Vitest suites and design/data guardrails
e2e/                       Playwright browser smoke tests over the built site
docs/ARCHITECTURE.md       Runtime model, data flow, free-tier decisions
docs/CI.md                 Workflow jobs, dependency caches, required checks
```

## Editing catalog data

The only hand-edited data file is `data/alternatives.json`. It is parsed by
`src/lib/schema.ts` in tests and at build time. Invalid data fails the build.

The file has two linked collections: `paidTools` (the products being replaced) and `alternatives`
(the free tools that replace them). An alternative points at one or more paid tools by slug.

Root shape:

```json
{
  "schemaVersion": 3,
  "updatedAt": "2026-10-26",
  "paidTools": [],
  "alternatives": []
}
```

### Paid tools

One record per paid product. Reuse the record when several alternatives replace the same product.

| Field          | Type     | Rules                                               |
| -------------- | -------- | --------------------------------------------------- |
| `slug`         | string   | Kebab-case, unique among paid tools                 |
| `name`         | string   | 1–80 characters, unique among paid tools            |
| `aliases`      | string[] | Short names people search for; may be empty         |
| `category`     | enum     | One of the closed list below                        |
| `vendor`       | string   | 1–80 characters; the company that sells the product |
| `pricing`      | object   | `{ "amount": "<list price>", "currency": "USD" }`   |
| `description`  | string   | 20–200 characters; what the paid product does       |
| `capabilities` | string[] | 2–8 unique kebab-case capability tags               |

### Alternatives

The free or open-source tool. Its slug also becomes a static route at `/t/<slug>`.

| Field          | Type              | Rules                                                                   |
| -------------- | ----------------- | ----------------------------------------------------------------------- |
| `slug`         | string            | Kebab-case derived from `name`; permanent once published                |
| `name`         | string            | 1–60 characters, unique among alternatives                              |
| `website`      | string            | Absolute https URL to the project's official site                       |
| `repo`         | string, optional  | Absolute https URL to the source repository                             |
| `license`      | string            | SPDX identifier, or a short label such as `Free tier`                   |
| `platforms`    | enum[]            | At least one value from the closed list below                           |
| `selfHostable` | boolean           | `true` when the user can host it themselves                             |
| `pricingModel` | enum              | `free`, `freemium`, `open-core`, or `paid-support`                      |
| `language`     | string            | Primary implementation language, or `Proprietary` when source is closed |
| `description`  | string            | 20–280 characters; what the tool does, not how free it is               |
| `sourceUrl`    | string            | Absolute https URL where the entry was verified                         |
| `verifiedAt`   | string            | ISO date (`YYYY-MM-DD`) the source was last checked                     |
| `replaces`     | string[]          | At least one paid-tool slug; no duplicates                              |
| `covers`       | string[]          | Non-empty subset of the capabilities its replaced tools declare         |
| `featured`     | boolean, optional | Defaults to `false`; the hero uses the first four featured alternatives |

The alternative's displayed category is derived from the paid tools it replaces, so all entries in
`replaces` must share one category.

`capabilities` lists the 2–8 kebab-case features that actually drive a swap for that paid product,
and `covers` lists the capabilities the alternative implements. Every `covers` value must be a
capability declared by at least one paid tool in that alternative's `replaces`. Both fields are
present on every committed entry because the coverage factor in ranking depends on them.

Categories (closed list in `src/lib/schema.ts`):

`design`, `media`, `office`, `productivity`, `security`, `storage`, `analytics`, `automation`,
`development`, `engineering`, `communication`, `education`.

Platforms (closed list):

`web`, `macos`, `windows`, `linux`, `ios`, `android`, `self-hosted`.

Pricing models (closed list): `free`, `freemium`, `open-core`, `paid-support`.

### Adding or editing a tool

1. Add or reuse a paid tool in `paidTools`. Reuse the existing record when the product is already in
   the catalog; edit its price only when the vendor's public list price changed.
2. Add the alternative in `alternatives`. Set `replaces` to the paid tool's slug, and list every
   product it replaces.
3. Declare 2–8 `capabilities` on the paid tool: the kebab-case features that actually drive a
   swap. Add `covers` to the alternative for the capabilities it implements; every value must be
   declared by one of its replaced paid tools. Do not leave either field empty or guess a tag.
4. Set `sourceUrl` to the page where you checked the licence, platforms, and self-hosting facts.
   Set `verifiedAt` to the date you checked them.
5. Set `updatedAt` to the date of the edit (`YYYY-MM-DD`).
6. Run `npm run data:validate`, `npm run data:check`, then `npm test` (or the full
   `npm run verify`). Run `npm run data:links` when the change adds or edits a URL.

When you edit an existing entry, update `verifiedAt` only after re-checking its source. Do not bump
the date just because the file changed.

Data rules:

- **Slugs are permanent.** Alternative and paid-tool slugs become URLs; never reuse or rename a
  published one. Create slugs from the name (`DaVinci Resolve` → `davinci-resolve`).
- **Both collections have pages.** Every paid tool and every alternative is generated at
  `/t/<slug>`. A paid tool page lists its alternatives in ranking order; an alternative page shows
  its own detail and links to the paid tools it replaces. A slug may not be used in both
  collections.
- **Every populated category has a page.** `/c/<category>` lists the paid tools in that category
  alphabetically with their alternative counts. Only categories with at least one paid tool are
  generated; an unknown or empty category is a 404.
- **No duplicates.** Slugs, names, and alternative websites are unique within their collection; the
  schema enforces it.
- **Aliases are searchable.** Put the brand variants and abbreviations people actually type in a
  paid tool's `aliases`, such as `PS` for Photoshop or `Premiere` for Premiere Pro. Keep the
  canonical product name in `name`.
- **Every reference resolves.** Every `replaces` slug must exist in `paidTools`, and every paid tool
  must be replaced by at least one alternative.
- **Capability tags are curated.** `paidTool.capabilities` holds 2–8 unique kebab-case tags naming
  the features that drive a swap for that product. No duplicates, no spaces, no uppercase. Every
  paid tool declares them.
- **`covers` must resolve to a declared capability.** Every `alternative.covers` value must be
  declared by at least one paid tool in that alternative's `replaces`; the schema rejects an orphan
  tag. Every alternative declares at least one. Use the same tag for the same feature across
  products.
- **One category per alternative.** Every paid tool an alternative replaces must share one category.
- **Provenance is required.** Every alternative needs `sourceUrl` and `verifiedAt`; the schema
  rejects an entry without them.
- **Price format.** USD list prices, one of: `$16/mo`, `$10/user/mo`, `$10/seat/mo`,
  `from $109/mo`, `from $249.95`, `from $4,000`. Use `from` when tiers vary. Do not invent a price;
  use the vendor's public list price. Editorial prices are reviewed by hand, not refreshed.
- **Licence format.** Use an SPDX identifier (`MIT`, `AGPL-3.0`, `MPL-2.0`, `GPL-3.0`) whenever one
  exists. Use `Free tier` only for a proprietary product with a genuinely free tier.
- **Language.** Use the project's primary implementation language. Use `Proprietary` when the
  source is not published.
- **Featured.** Keep at least four featured alternatives so the hero ledger is populated; four to
  six is the intended range.
- **Dates.** Set `updatedAt` to the date of the edit (`YYYY-MM-DD`).
- **Schema changes.** If you add or rename a field, bump `schemaVersion`, update these tables,
  update `tests/`, and update the README example.
- **Adding a category.** Add it to `CATEGORIES` in `src/lib/schema.ts`, add it to this document, and
  run `npm run data:validate`. Do not add a one-off category for a single entry.
- **Generated data.** Never hand-edit `data/stats.json` or anything in `out/`. Those are outputs.

### Refreshing generated stats

`data/stats.json` is generated by `npm run refresh`, validated against `src/lib/stats.ts`, and
committed by `.github/workflows/refresh.yml`.

- Only `repo` URLs hosted on `github.com` are queried. Repositories on another host are recorded as
  skipped.
- Each GitHub entry records stars, detected licence, last push, archived state, and the latest
  release tag and publish date.
- The refresh never writes `data/alternatives.json`, so descriptions, prices, and licence labels
  stay editorial.
- A malformed payload, an authentication failure, an exhausted rate limit, or a run in which every
  repository request fails aborts without writing: the previous stats file stays intact. A rate
  limit is retried with backoff first.
- A run that finds identical metadata leaves the file untouched, so it produces no empty commit.
- `npm run refresh -- --offline` replays `fixtures/refresh/github.json` and never uses the network.

Validate before committing:

```bash
npm run data:validate
```

### Catalog quality report

`npm run data:check` prints a readable report and exits non-zero when the catalog has a schema
violation, a duplicate slug or name, or missing `sourceUrl`/`verifiedAt` provenance. Every finding
names the collection, index, and field, such as `alternatives[4] (penpot) · sourceUrl`.

The report also lists warnings that do not fail the run:

- alternatives whose `verifiedAt` is more than 180 days before `--today`;
- paid tools with fewer than `--min-alternatives` (default 2) replacements.

`npm run data:links` adds the outbound link check. It sends `HEAD` with an 8-second timeout, follows
redirects, and falls back to a ranged `GET` when a host rejects `HEAD`. Only a 404, a 410, a DNS
failure, or a connect failure counts as dead. Timeouts, 5xx responses, 405, 401, 403, 429, and other
unexpected statuses are recorded as skipped with a reason, listed with their entry and field, and
excluded from the threshold. The run fails when the number of dead URLs is greater than
`--max-dead` (default 5; the scheduled workflow passes 5 explicitly). Hosts that are known to block
automated requests or time out intermittently belong in `DEFAULT_ALLOWED_HOSTS` in
`src/lib/link-check.ts` with a written reason and a review date; a one-off exception can use
`--allow-host host=reason`. Never allowlist a host just to hide a real dead link.

`npm run data:check` runs in the `verify` job of `ci.yml`; the link sweep runs in the daily
`.github/workflows/links.yml`. Use `--report reports/catalog-report.md` to write the Markdown
report; the link workflow appends it to the step summary and uploads it as the `catalog-report`
artifact. The report directory is generated output and is not committed. Staleness renders as a
count plus the ten oldest entries, each naming its `verifiedAt` field.

## Changing the app shell

- Read `DESIGN.md` before touching layout, type, or colour.
- Use existing tokens. Add a token only when a real component needs it, then document both theme
  values in `DESIGN.md` and add it to the required list in `tests/design-tokens.test.ts`.
- Never write a hex, `rgb()`, or `hsl()` value outside `src/styles/tokens.css`, and never reference a
  raw palette value from a component. Never use inline `style` attributes for colour.
- The semantic colour tokens resolve through `data-theme` on `<html>`: `:root` holds the light
  values and `[data-theme='dark']` holds the dark values. Do not add a runtime theming service or
  store a theme preference.
- The tokens in `src/styles/tokens.css` are exposed to Tailwind through `@theme`, so `bg-surface`,
  `text-text`, `font-display`, `text-lg`, and the other token names are utilities. Use them, or
  `var(--token)`, but never a literal value.
- Keep component CSS in the component's CSS module (`SiteHeader.module.css`). Global CSS is only for
  reset, base typography, tokens, and genuinely shared utilities (`.shell`, `.button`, `.tag`,
  `.kicker`). Do not name a global class after a Tailwind utility: Tailwind's utility layer wins.
- Prefer semantic HTML. One `<h1>` per page; do not skip heading levels.
- Do not add client components or browser JavaScript unless the feature needs it. Next.js already
  ships the React runtime; a page that needs no interactivity must stay a server component. If a
  feature does need JavaScript, the static content must still work without it (progressive
  enhancement).
- Preserve the accessibility floor: visible focus, AA contrast, 44px targets where practical,
  reduced-motion handling, and no colour-only meaning.
- Theme preference is three-state (`system`, `light`, `dark`). `src/lib/theme.ts` owns the storage
  key and resolution rules. The inline head script must stay blocking and before the body so a
  stored dark choice paints with no flash of the light theme. Do not add other `localStorage` keys.

## Code style

- TypeScript strict mode. No `any`; prefer schema-inferred types. Use `import type` for type-only
  imports (`verbatimModuleSyntax` is on).
- Prettier owns formatting: 2 spaces, single quotes, semicolons, trailing commas, 100 columns.
  Run `npm run format` before committing.
- File names: `PascalCase.tsx` for components, `camelCase.ts` for library modules, `*.test.ts` for
  tests, lowercase filenames for route files and assets.
- CSS classes: kebab-case with a light BEM convention (`catalog-row__name`, `button--primary`).
  Class names inside a CSS module may be camelCase because they are imported as an object.
- Functions: verbs in camelCase. Export named functions, not default exports, except where Next.js
  requires a default export (`page.tsx`, `layout.tsx`, `not-found.tsx`).
- Imports: `node:` prefix for built-ins, the `@/` alias for `src/`, relative paths within a folder.
- Validate external or file-based data at the boundary with Zod. Do not add defensive checks for
  values the schema or TypeScript already guarantees.
- Prefer self-documenting code. A comment is justified only when it records a non-obvious constraint
  that types and tests cannot express.
- Copy is sentence case, plain, and specific. No all-caps labels, exclamation marks, or hype.

## Testing

- Unit tests live in `tests/` and run with Vitest in the Node environment.
- Browser smoke tests live in `e2e/` and run with Playwright against the built `out/` site;
  `npm run test:e2e` builds first, then `playwright.config.ts` serves the output on port 4173.
  Committed screenshot baselines live in `e2e/*-snapshots/`; update them with
  `npx playwright test --update-snapshots` only after reviewing the image diff.
- Playwright always runs headless. Install Chromium once with
  `npx playwright install --with-deps chromium`; CI must run the same command before the suite.
- Add unit tests for pure logic (search, ranking, formatting, data transforms).
- Add a guardrail test when a rule can be checked mechanically (tokens, schema, budgets).
- Mock `fetch` in tests. Never call the network from a test. The link checker takes its fetch
  implementation as an argument so tests can inject a fake.
- For a data change, `npm run data:validate` and `npm run data:check` plus the full suite must pass.
  Run `npm run data:links` when a URL is added or changed.
- For an app-shell change, `npm run typecheck`, `npm run lint`, and `npm run build` must pass, and
  the page must render at mobile and desktop widths.
- Do not snapshot whole pages; assert the specific markup or behaviour that matters.

## Commit conventions

Use Conventional Commits.

```text
<type>(<scope>): <imperative summary>

<why the change is needed, if it is not obvious>

Refs: T-<ticket>
```

- Types: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`, `perf`, `build`, `ci`.
- Scopes: `catalog`, `data`, `search`, `pages`, `design`, `docs`, `infra`.
- Summary: imperative, lowercase, no trailing period, 72 characters or fewer.
- Body: explain _why_, not _what_. Wrap at 72 characters.
- Footer: reference the ticket with `Refs: T-1` (or the current ticket key). Never put the ticket in
  the scope; scopes describe the area.
- Breaking changes: add `!` after the type/scope and a `BREAKING CHANGE:` footer.
- One logical change per commit. Include the test and documentation change in the same commit.
- Do not commit `out/`, `.next/`, `node_modules/`, coverage output, `.chillax/` runtime state, or
  secrets.

Examples:

```text
feat(catalog): add Penpot entry

Refs: T-4
```

```text
fix(design): replace literal row colour with a token

The catalog row used a hex value, which the token guardrail rejects.

Refs: T-7
```

## Ticket and branch workflow

This repository is worked through Chillax tickets.

- Work only inside the ticket's worktree. Do not switch branches, merge, rebase, or push; Chillax
  owns the branch and the review hand-off.
- Restate the acceptance criteria as a checklist before writing code.
- Commit small, meaningful commits that reference the ticket key.
- Report progress at each milestone: starting, tests green, ready for review, blocked.
- When the work is done, call `request_review` with a summary and how you tested it. Do not request
  review while tests are failing.
- If requirements are unclear, ask the PM rather than guessing. If the ticket is not yours, hand it
  off.

## Do / Don't

**Do**

- Keep the site static, the data in JSON, and the running cost at zero.
- Use design tokens and validate the catalog.
- Add tests for behaviour and guardrails for rules.
- Update the docs when a rule or command changes.
- Make the smallest change that satisfies the ticket.
- Check the free-tier impact of any new dependency or service.

**Don't**

- Add an SSR adapter or anything other than `output: 'export'`, server endpoints, a database, a CMS,
  or hosted search.
- Add analytics, pixels, session replay, or third-party scripts.
- Require an API key or a paid plan at build or runtime.
- Hardcode colours, use inline colour styles, or bypass the token test.
- Edit `out/`, `data/stats.json`, or other generated output by hand.
- Invent prices, scare quotes, or marketing claims.
- Use `any`, disable strict mode, or silence type errors.
- Add a dependency without a concrete need and a note in the review summary.
- Commit generated files, secrets, or `.chillax/` runtime state.

## Definition of done

- `npm run verify` passes: `tsc --noEmit`, ESLint, all Vitest suites, and a production build.
- `npm run test:e2e` passes when a change affects the rendered shell.
- The pull request's `verify` and `e2e` checks pass.
- `npm run data:validate` and `npm run data:check` pass for any catalog change.
- `npm run data:links` passes for any catalog change that adds or edits a URL.
- New behaviour has tests; new rules have guardrails.
- Documentation is updated when commands, data shape, or constraints change.
- The change stays within the free-to-host, free-to-run constraint.
- Commits follow the convention and reference the ticket.

## Where to look

| Question                                             | File                                     |
| ---------------------------------------------------- | ---------------------------------------- |
| What are we building and how do I run it?            | `README.md`                              |
| What is the current milestone and its exit criteria? | `PLAN.md`                                |
| What colours, type, spacing, and states may I use?   | `DESIGN.md`                              |
| How does the static build and data flow work?        | `docs/ARCHITECTURE.md`                   |
| How are pull requests verified?                      | `.github/workflows/ci.yml`, `docs/CI.md` |
| What is the exact catalog schema and data rule?      | `src/lib/schema.ts`, this file           |
