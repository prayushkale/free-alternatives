# Free Alternatives

A static index of free and open-source tools that replace paid software. Each entry names the free
tool, the paid product it replaces, that product's list price, the licence, supported platforms, and
links to the project.

The site exists because the alternatives are usually already there, just scattered across blog posts
and awesome-lists. This repository keeps one reviewed, versioned catalog and renders it as a fast
static site.

## The core constraint

The site must stay free to host and free to run.

- Output is static HTML/CSS. No server, database, or runtime service.
- Catalog data is committed JSON, reviewed like code.
- No paid API, hosted search, CMS, or analytics service at runtime.
- No accounts, tracking, or affiliate links.
- The daily refresh runs on GitHub Actions using the repository-scoped `GITHUB_TOKEN`; it uses no
  custom secrets.

Any feature that needs a paid service at runtime does not ship. See `docs/ARCHITECTURE.md` for the
technical guardrails.

## Status

Milestone 0 (scaffolding) is complete: the Next.js static-export shell, design tokens, catalog
schema, 60+ paid tools, and documentation exist. The home page has a client-side search over the
catalog that tolerates typos, resolves documented brand aliases such as `PS` and `Premiere`, and
offers nearest matches plus category links when nothing matches. The search index is built from the
catalog at build time; no search service is contacted at runtime. Repository metadata is refreshed
daily into `data/stats.json` on GitHub Actions. The site deploys to Cloudflare Pages. Every paid tool
has a static detail page that ranks its free alternatives, and every alternative has its own detail
page; both use the explainable ranking engine. Every populated category has a static browse page at
`/c/<category>` that lists its paid tools alphabetically with alternative counts and links to the
sibling categories. Filters remain planned in `PLAN.md`.

## Local setup

Requirements:

- Node.js 22 LTS. `.nvmrc` pins `22.23.4`; the package requires at least `22.22.0`.
- npm 9.6.5 or newer.

```bash
nvm use
npm install
npm run dev
```

The dev server prints the local URL, usually `http://localhost:3000`.

If your environment sets `NODE_ENV=production` or `npm config get omit` returns `dev`, npm skips the
checker, test, and formatting dependencies. Install them explicitly:

```bash
npm install --include=dev
```

## Commands

| Command                 | What it does                                       |
| ----------------------- | -------------------------------------------------- |
| `npm run dev`           | Start the Next.js dev server with hot reload       |
| `npm run build`         | Export the static site into `out/`                 |
| `npm run preview`       | Serve the built `out/` locally                     |
| `npm run typecheck`     | Generate route types, then run `tsc --noEmit`      |
| `npm run lint`          | Lint with ESLint and `eslint-config-next`          |
| `npm test`              | Run the Vitest suite                               |
| `npm run test:watch`    | Run Vitest in watch mode                           |
| `npm run test:e2e`      | Build the site, serve it, run Playwright headless  |
| `npm run data:validate` | Validate the catalog and generated stats           |
| `npm run data:check`    | Print the catalog quality report (offline)         |
| `npm run data:links`    | Check catalog links, then print the report         |
| `npm run refresh`       | Refresh repository metadata into `data/stats.json` |
| `npm run format`        | Format the repository with Prettier                |
| `npm run format:check`  | Check formatting without writing                   |
| `npm run verify`        | Run typecheck, lint, tests, and a production build |

Run `npm run verify` before opening a review. It is the same sequence the project treats as the
definition of done.

## Testing

Unit tests live in `tests/` and run with Vitest:

```bash
npm test
```

Browser tests live in `e2e/` and run with Playwright over the built static site:

```bash
npx playwright install --with-deps chromium   # once per machine and in CI
npm run test:e2e
```

`npm run test:e2e` builds the site, serves `out/` on port 4173, and runs the suite in headless
Chromium: shell and search behaviour, a theme and contrast sweep of `/`, `/t/<slug>`, and
`/c/<category>` in light and dark, and one screenshot baseline per route and theme. No display
server is needed. Set `CI=1` locally to use the CI configuration (one worker, retries, GitHub
reporter).

Screenshot baselines live in `e2e/*-snapshots/`. The snapshot path omits the platform token so macOS
and Linux compare against the same files, and `maxDiffPixelRatio` in `playwright.config.ts` absorbs
font rasterisation drift. Update them deliberately, never to make a failing run green:

```bash
npm run build
npx playwright test --update-snapshots
```

A theme change rewrites every baseline; a layout change should only move the routes it touches.
Review the images in the pull request.

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request and on pushes to the long-lived branches
(`main` and `dev`):

- `verify` installs from the lockfile, then runs lint, typecheck, catalog validation, the catalog
  quality report, unit tests, and the static build.
- `e2e` installs Chromium and runs the headless Playwright smoke test over the built site.

Both jobs are required checks on `dev` and `main`, so a lint error, type error, failing test, broken
build, invalid catalog entry, duplicate slug, or missing provenance blocks the merge into either
branch. Stale entries and thin coverage are reported as warnings.

The outbound link sweep is not a pull request gate. `.github/workflows/links.yml` runs
`npm run data:links` daily at 07:00 UTC and on `workflow_dispatch`, and fails when more than five
outbound URLs are dead. It appends the report to the workflow step summary and uploads it as an
artifact. External hosts are too flaky to block unrelated merges. `node_modules` and Playwright
browsers are cached between runs; an exact dependency hit skips the cold install. See `docs/CI.md`
for the caching details and the branch protection setup.

## Editing the catalog

The only hand-edited data file is `data/alternatives.json`. It contains two linked collections —
`paidTools` (the products being replaced) and `alternatives` (the free tools that replace them) — and
is validated against `src/lib/schema.ts` during tests and at build time.

A minimal pair:

```json
{
  "schemaVersion": 3,
  "updatedAt": "2026-10-26",
  "paidTools": [
    {
      "slug": "figma-professional",
      "name": "Figma Professional",
      "aliases": ["Figma"],
      "category": "design",
      "vendor": "Figma",
      "pricing": { "amount": "$16/mo", "currency": "USD" },
      "description": "Collaborative interface design and prototyping for product teams.",
      "capabilities": ["interface-design", "prototyping", "real-time-collaboration"]
    }
  ],
  "alternatives": [
    {
      "slug": "penpot",
      "name": "Penpot",
      "website": "https://penpot.app",
      "repo": "https://github.com/penpot/penpot",
      "license": "MPL-2.0",
      "platforms": ["web", "self-hosted"],
      "selfHostable": true,
      "pricingModel": "open-core",
      "language": "Clojure",
      "description": "Open-source design and prototyping for product teams.",
      "sourceUrl": "https://github.com/penpot/penpot",
      "verifiedAt": "2026-10-24",
      "replaces": ["figma-professional"],
      "covers": ["interface-design", "prototyping"],
      "featured": true
    }
  ]
}
```

Rules:

- `slug` is lowercase kebab-case derived from the name, and never changes once published.
- `aliases` on a paid tool are searchable brand variants and abbreviations. Add the short forms
  people type, for example `PS` for Photoshop or `Premiere` for Premiere Pro.
- Every alternative points at one or more existing `paidTools` slugs, and every paid tool is replaced
  by at least one alternative.
- `selfHostable`, `pricingModel`, and `language` describe the free tool itself.
- `sourceUrl` and `verifiedAt` are required provenance on every alternative.
- `capabilities` on a paid tool and `covers` on an alternative are optional. When present,
  `capabilities` holds 2–8 unique kebab-case tags and every `covers` value must be declared by at
  least one paid tool in that alternative's `replaces`.
- `category` and `platforms` come from the closed lists in `src/lib/schema.ts`.
- Set `updatedAt` to the date of the edit, then run `npm run data:validate` and
  `npm run data:check`.

Full editing rules, including how to add a category, are in `AGENTS.md`.

## Catalog checks

`npm run data:check` prints a report covering schema violations, duplicate slugs and names, missing
provenance, entries not verified in 180 days, and paid tools with fewer than two alternatives.
Schema, duplicate, and provenance failures exit non-zero; staleness and coverage are warnings. Every
finding names the entry and field. Staleness is shown as a count plus the ten oldest entries, each
naming its `verifiedAt` field. The merge gate runs this command in the `verify` job.

`npm run data:links` runs the same checks plus an outbound link check: `HEAD` with an 8-second
timeout, redirects followed, and a ranged `GET` fallback when a host rejects `HEAD`. Only a 404, a
410, a DNS failure, or a connect failure counts as dead. Timeouts, 5xx responses, 405, 401, 403,
429, and other unexpected statuses are recorded as skipped with a reason and excluded from the
threshold. The command fails when more than five URLs are dead; change the limit with `--max-dead`.
Add a reviewed exception to `DEFAULT_ALLOWED_HOSTS` in `src/lib/link-check.ts` with a reason and a
review date, or pass `--allow-host host=reason` for a one-off run.

Both commands accept `--report reports/catalog-report.md`. The report directory is generated output
and is not committed. The daily `links` workflow runs the link check, appends the Markdown report to
the workflow step summary, and uploads it as an artifact.

## How the daily data refresh works

The catalog's editorial fields (name, description, price, licence label) are human-edited.
Machine-checkable repository metadata is refreshed on a schedule by
`.github/workflows/refresh.yml`.

1. The workflow runs every day at 06:00 UTC and can also be started manually from the Actions tab
   (`workflow_dispatch`).
2. `npm run refresh` reads `data/alternatives.json` and requests every `repo` URL hosted on
   `github.com` from the GitHub REST API: stars, last push, archived state, detected licence, and
   the latest release tag and publish date. Repositories on another host are recorded as skipped.
   The workflow's `GITHUB_TOKEN` is the only credential, so there is no paid API and no custom
   secret.
3. The full stats object is validated with Zod and written to `data/stats.json`, a generated file
   that is committed to the repository. Requests are retried with backoff when GitHub returns a
   rate limit or a server error.
4. The workflow validates the generated file, then commits only when `data/stats.json` changed. A
   run that finds identical metadata leaves the file untouched, so there is no daily no-op commit.
5. The build and the deployed site read the committed JSON files only; they never fetch metadata
   from the network. GitHub does not start `push`-triggered workflows for a commit pushed with the
   workflow's `GITHUB_TOKEN`, so after a changed commit the workflow dispatches `deploy.yml`
   explicitly; `workflow_dispatch` is exempt from that rule and publishes the refreshed stats.

The refresh only reads `data/alternatives.json`; it never writes an editorial description, price,
or licence label. If a rate limit, authentication failure, malformed payload, or a run in which every
repository request fails stops a run, the job fails loudly and no file is written: the last committed
`data/stats.json` stays in place, and the site still builds.

Replay the pipeline locally without network access:

```bash
npm run refresh -- --offline
```

Offline mode uses the committed fixtures in `fixtures/refresh/github.json` and marks GitHub
repositories without a fixture as skipped. A live run needs `GITHUB_TOKEN` in the environment.

## Deployment

The build produces a static `out/` directory that can be served by any free static host. Production
runs on Cloudflare Pages' free tier at
[freealternatives.prayush.dev](https://freealternatives.prayush.dev). `next.config.ts` keeps
`output: 'export'`; there is no server runtime and no runtime dependency.

| Setting           | Value                                  |
| ----------------- | -------------------------------------- |
| Pages project     | `free-alternatives`                    |
| Production URL    | `https://freealternatives.prayush.dev` |
| Build command     | `npm run verify`                       |
| Output directory  | `out`                                  |
| Production branch | `main`                                 |

### How deploys run

`.github/workflows/deploy.yml` runs on every pull request and on every push to `main`:

1. Installs from the lockfile with `npm ci --include=dev`.
2. Runs `npm run verify`. A failing gate stops the workflow before anything is uploaded.
3. Uploads `out/` with `wrangler pages deploy`.
   - A push to `main` deploys to production.
   - A pull request deploys a preview on its branch alias and comments the URL on the pull request.
     Preview deploys are skipped for pull requests from forks, which do not receive repository
     secrets.

The gate and the upload run in the same job, so a lint error, type error, failing test, or broken
build can never reach production.

### Required secrets

Set these under **Settings → Secrets and variables → Actions**. Never commit them to the repository.

| Secret                  | Where to get it                                                                                                  |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`  | Cloudflare dashboard → **My Profile → API Tokens → Create Token**, using the **Cloudflare Pages: Edit** template |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare dashboard → **Workers & Pages**, in the account sidebar                                               |

The token only needs Pages edit rights for this account. Rotate it if it leaks; nothing else in the
build reads it.

### One-time project setup

The project, its domain, and the DNS record were created once per account. To reproduce them:

```bash
cf pages create --name free-alternatives --production-branch main \
  --build-config-build-command "npm run verify" \
  --build-config-destination-dir out
cf pages domains create free-alternatives --name freealternatives.prayush.dev

# The dashboard adds this record automatically; the CLI/API flow creates it explicitly.
cf dns records create --zone prayush.dev --body \
  '{"type":"CNAME","name":"freealternatives","content":"free-alternatives.pages.dev","proxied":true,"ttl":1}'
```

The build command is recorded on the project for reference. Deploys run from GitHub Actions, which
uploads the already-built `out/` directory; Cloudflare does not rebuild it. `wrangler.toml` records
the project name and output directory so a local `wrangler pages deploy` needs no extra flags.

### DNS and TLS

`prayush.dev` is a Cloudflare zone on the same account. Adding the custom domain through the
dashboard creates the proxied `CNAME` automatically; the CLI/API setup above creates it explicitly.
Cloudflare then issues and renews the certificate and serves HTTPS at the edge. Issuance takes a few
minutes on first setup.

If the domain is ever moved to another DNS provider, add the record manually:

| Type  | Name               | Target                        | Proxy            |
| ----- | ------------------ | ----------------------------- | ---------------- |
| CNAME | `freealternatives` | `free-alternatives.pages.dev` | Proxied (orange) |

Do not point DNS at Pages without first adding the domain to the project; that produces a 522. Wait
for the domain to show **Active** on the project's **Custom domains** page before testing HTTPS.

### Free-tier budget

Cloudflare Pages Free plan, checked 2026-10-26:

- 500 builds per month, one build at a time, 20-minute timeout.
- 20,000 files per deployment, 25 MiB per file.
- 100 custom domains per project and unlimited preview deployments.

This site deploys a few dozen files and only deploys on merges and pull-request updates, so it stays
well inside every limit. Static asset hosting on Pages has no metered request or bandwidth line in
the Free plan; the project uses no Pages Functions or other paid add-on.

### Rollback

Cloudflare keeps every deployment. Open **Workers & Pages → free-alternatives → Deployments**,
select the last known-good one, and choose **Rollback**. Alternatively, revert the offending commit
on `main`; the resulting push deploys the reverted tree through the normal workflow.

## Project layout

```text
playwright.config.ts       Headless Playwright config; serves out/ on port 4173
wrangler.toml              Cloudflare Pages project name and output directory
.github/
  workflows/ci.yml         Pull request gate: verify and e2e jobs
  workflows/links.yml      Daily outbound link sweep, report to step summary
  workflows/deploy.yml     Verify, then deploy to Cloudflare Pages
  workflows/refresh.yml    Daily metadata refresh and stats commit
data/
  alternatives.json        Curated catalog, the only hand-edited data file
  stats.json               Generated repository metadata, committed by the refresh
docs/
  ARCHITECTURE.md          Runtime model, data flow, free-tier decisions
  CI.md                    Workflow jobs, caching, and required checks
fixtures/
  refresh/github.json      Offline responses for `npm run refresh -- --offline`
scripts/
  check-catalog.ts         Catalog quality report and outbound link check
  refresh.ts               Refresh CLI; reads the catalog and writes stats
src/
  app/                     App Router routes, root layout, global CSS
  components/              Header, footer, and search combobox components
  lib/                     Schema, catalog checks, route and search helpers
  styles/                  tokens.css and base.css
tests/                     Vitest suites and guardrails
e2e/                       Playwright browser smoke tests
AGENTS.md                  Working rules for human and AI contributors
DESIGN.md                  Palette, typography, spacing, component states
PLAN.md                    Milestones and testable exit criteria
```

## Documentation

- `AGENTS.md` — stack, commands, code style, data rules, commit conventions, do/don't.
- `PLAN.md` — milestones for the dataset, search, detail pages, ranking, refresh, and deploy.
- `DESIGN.md` — the design system that the app shell must follow.
- `docs/ARCHITECTURE.md` — how the static build, data flow, and refresh pipeline fit together.
- `docs/CI.md` — the pull request gate, dependency caches, and required status checks.
