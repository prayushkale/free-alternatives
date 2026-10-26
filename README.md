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
schema, 20 seed entries, and documentation exist. Search, detail pages, ranking, the daily refresh, and deployment are
planned in `PLAN.md`.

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
| `npm run data:validate` | Validate `data/alternatives.json` only             |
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

Browser smoke tests live in `e2e/` and run with Playwright over the built static site:

```bash
npx playwright install --with-deps chromium   # once per machine and in CI
npm run test:e2e
```

`npm run test:e2e` builds the site, serves `out/` on port 4173, and runs the smoke spec in headless
Chromium. No display server is needed. Set `CI=1` locally to use the CI configuration (one worker,
retries, GitHub reporter).

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request and on pushes to the long-lived branches
(`main` and `dev`):

- `verify` installs from the lockfile, then runs lint, typecheck, catalog validation, unit tests,
  and the static build.
- `e2e` installs Chromium and runs the headless Playwright smoke test over the built site.

Both jobs are required checks on `dev` and `main`, so a lint error, type error, failing test, or
broken build blocks the merge into either branch. `node_modules` and Playwright browsers are cached
between runs; an exact dependency hit skips the cold install. See `docs/CI.md` for the caching
details and the branch protection setup.

## Editing the catalog

The only hand-edited data file is `data/alternatives.json`. It is validated against
`src/lib/schema.ts` during tests and at build time.

A minimal entry:

```json
{
  "slug": "penpot",
  "name": "Penpot",
  "tagline": "Open-source design and prototyping for product teams.",
  "url": "https://penpot.app",
  "repo": "https://github.com/penpot/penpot",
  "category": "design",
  "license": "MPL-2.0",
  "platforms": ["web", "self-hosted"],
  "replaces": [{ "name": "Figma Professional", "price": "$16/mo" }],
  "featured": true
}
```

Rules:

- `slug` is lowercase kebab-case derived from the name, and never changes once published.
- `tagline` is 20–140 characters and describes what the tool does, not how free it is.
- At least one entry in `replaces` is required; prices use the format defined in `AGENTS.md`.
- `category` and `platforms` come from the closed lists in `src/lib/schema.ts`.
- Set `updatedAt` to the date of the edit, then run `npm run data:validate`.

Full editing rules, including how to add a category, are in `AGENTS.md`.

## How the daily data refresh works

The catalog's editorial fields (name, tagline, price, licence) are human-edited. Machine-checkable
repository metadata is refreshed on a schedule.

1. A daily GitHub Actions cron job runs `npm run refresh` (milestone M4).
2. The script reads `data/alternatives.json`, then fetches public metadata for entries with a `repo`
   URL: stars, last push, archived status, and detected licence. It uses the workflow's
   `GITHUB_TOKEN`, so there is no paid API and no custom secret.
3. It writes the result to `data/stats.json`, a generated file that is committed to the repository.
   The file records `fetchedAt` and the per-slug metadata.
4. The workflow commits only when the generated file changes. That commit triggers a new static
   deploy.
5. During the build, pages merge the curated catalog with the generated stats. The build and the
   deployed site never fetch metadata from the network.

If the refresh fails or hits a rate limit, the last committed `data/stats.json` remains in place and
the site still builds. A failed refresh never blocks a build. The script must never overwrite
editorial fields.

Until M4 lands, the catalog is edited manually and `data/stats.json` does not exist; pages fall back
to the curated data only.

## Deployment

The build produces a static `out/` directory that can be served by any free static host. The target
for milestone M6 is Cloudflare Pages' free tier, with a production deploy from `main` and preview
deploys for pull requests. `next.config.ts` keeps `output: 'export'`; there is no server runtime and
no runtime dependency.

## Project layout

```text
playwright.config.ts       Headless Playwright config; serves out/ on port 4173
.github/
  workflows/ci.yml         Pull request gate: verify and e2e jobs
data/
  alternatives.json        Curated catalog, the only hand-edited data file
docs/
  ARCHITECTURE.md          Runtime model, data flow, free-tier decisions
  CI.md                    Workflow jobs, caching, and required checks
src/
  app/                     App Router routes, root layout, global CSS
  components/              Header, footer, and shell components
  lib/                     Zod schema, catalog loader, route helpers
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
