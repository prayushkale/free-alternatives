# Continuous integration

`.github/workflows/ci.yml` is the merge gate. It runs on every pull request and on every push to a
long-lived branch (`main` and `dev`). With the branch protection described below, a pull request
cannot merge unless both jobs pass.

## Jobs

| Job       | Steps                                                          | What a failure means                            |
| --------- | -------------------------------------------------------------- | ----------------------------------------------- |
| `verify`  | install, lint, typecheck, data validation, tests, static build | The commit breaks a documented local gate       |
| `catalog` | install, catalog report, outbound link check                   | Catalog data is invalid or too many links break |
| `e2e`     | install, Playwright Chromium, e2e smoke, static build          | The built site does not serve the shell/catalog |

`npm run verify` is the same gate run locally. `npm run test:e2e` is the same smoke path the `e2e`
job runs.

Every step is an ordinary command. A non-zero exit fails the job, and a failed job fails the
workflow: there is no `continue-on-error` and no `|| true` in the workflow.

## Required checks

Protect every long-lived branch. Approved work is merged into `dev`, and `main` only receives
releases, so both branches need the same gate. Add a branch protection rule with `verify`,
`catalog`, and `e2e` as required status checks for each of `dev` and `main`:

1. Repository **Settings → Branches → Add branch protection rule** for `dev`, then repeat for
   `main`.
2. Enable **Require status checks to pass before merging**.
3. Select `verify`, `catalog`, and `e2e` (they appear after the first workflow run on a pull
   request).
4. Optionally enable **Require branches to be up to date before merging**.

With those checks required, a pull request that introduces a type error fails `verify` at the
Typecheck step and cannot merge into either branch. Keep the jobs unsplit: one required context
covers lint, typecheck, unit tests, and build; `catalog` covers data quality and links.

## Dependency caching

Two caches keep repeat runs short:

- `node_modules`, keyed by the operating system, `package.json`, `package-lock.json`, and `.nvmrc`.
  An exact cache hit skips `npm ci --include=dev`; a miss installs from the lockfile.
  `actions/setup-node` also caches the npm tarball cache for that first install.
- Playwright browsers in `~/.cache/ms-playwright`, keyed by the operating system and
  `package-lock.json`. A cache hit skips the browser download and only refreshes system packages.

The keys include the lockfile, so a dependency change always produces a cold install and never
reuses a stale `node_modules` tree. GitHub's repository cache limit and unused-cache eviction
apply.

## Failure artifacts

When the `e2e` job fails, it uploads `test-results/` as a `playwright-results` artifact for seven
days. That directory holds the trace from `trace: 'on-first-retry'` and any other per-test output.
CI uses the `github` reporter, which writes annotations instead of an HTML report, so no
`playwright-report/` directory is produced and the upload must target `test-results/`.

The `catalog` job always uploads `reports/catalog-report.md` as the `catalog-report` artifact for
seven days, so a failing link check still leaves the report available.

## Catalog report

The `catalog` job runs `npm run data:links -- --max-dead 5 --report reports/catalog-report.md`. The
command prints the report to the job log and writes the Markdown copy that the workflow uploads.

The check fails the job on a schema violation, a duplicate slug or name, missing `sourceUrl` or
`verifiedAt` provenance, or more than five dead outbound URLs. It reports, but does not fail on,
alternatives not verified in 180 days and paid tools with fewer than two alternatives.

The link check sends `HEAD` with an 8-second timeout and follows redirects. A host that rejects
`HEAD` gets a ranged `GET`; 401, 403, and 429 responses are treated as blocked by bot protection and
are not counted as dead. Reviewed exceptions live in `DEFAULT_ALLOWED_HOSTS` in
`src/lib/link-check.ts`, each with a reason, and `--allow-host host=reason` covers a one-off run.
Allowlisting a host hides a real dead link, so understand a failure before adding it.

## Deployment workflow

`.github/workflows/deploy.yml` is separate from the merge gate. It runs on every pull request and
on pushes to `main`, repeats `npm run verify`, and only then uploads the built `out/` directory to
Cloudflare Pages with Wrangler.

| Event                       | Result                                                         |
| --------------------------- | -------------------------------------------------------------- |
| Push to `main`              | Production deploy at `https://freealternatives.prayush.dev`    |
| Pull request from this repo | Preview alias on the branch plus a comment on the pull request |
| Pull request from a fork    | No deploy; fork runs do not receive repository secrets         |

The deploy job has `contents: read` and `pull-requests: write`. Its concurrency group cancels a
superseded preview run and queues production runs, so the newest `main` commit wins. It stops before
uploading if `npm run verify` fails.

## Refresh workflow

`.github/workflows/refresh.yml` keeps `data/stats.json` current. It runs daily at 06:00 UTC and on
`workflow_dispatch`, has `contents: write`, and uses only the repository-scoped `GITHUB_TOKEN`.

| Step     | What it does                                                                      |
| -------- | --------------------------------------------------------------------------------- |
| Install  | `npm ci --include=dev`                                                            |
| Refresh  | `npm run refresh` fetches GitHub metadata, with backoff for rate limits           |
| Validate | `npm run data:validate` checks the catalog and the generated stats file           |
| Commit   | Stages only `data/stats.json`, commits when it changed, and pushes; no-op exits 0 |

A validation failure stops the workflow before the commit step, so invalid output never reaches the
branch. A failed refresh writes nothing and leaves the previous stats file intact: that covers a
malformed payload, a rejected token (401 or a non-rate-limit 403), an exhausted rate limit, and a run
in which every repository request fails. The workflow fails loudly instead of committing an all-error
stats file.

The commit is pushed with `GITHUB_TOKEN`, and GitHub does not start `push`-triggered workflows for
such commits, so neither `ci.yml` nor `deploy.yml` runs for it. The refreshed data reaches the
deployed site on the next push to `main`. The job does not run `npm run verify`: pull requests and
the deploy workflow own the full gate, and the refresh only writes one validated data file.

## Cost and secrets

- GitHub-hosted `ubuntu-latest` runners on the repository's free Actions allowance.
- `ci.yml` uses no secret; it only reads the repository and sets `permissions: contents: read`.
- `deploy.yml` reads `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from repository secrets.
  Neither value is committed; both are documented in `README.md`.
- `refresh.yml` uses only the built-in `GITHUB_TOKEN` and needs `contents: write` to push the
  refreshed `data/stats.json`. No custom secret is created.
- `NEXT_TELEMETRY_DISABLED=1` keeps the build quiet and free of telemetry.
- Concurrent runs for the same pull request are cancelled, so a superseded push does not hold a
  runner.

## Reproducing a failure locally

```bash
nvm use
npm ci --include=dev
npm run lint
npm run typecheck
npm run data:validate
npm run data:check
npm run data:links
npm test
npm run build
npx playwright install --with-deps chromium
npm run test:e2e
```

`npm run verify` combines the typecheck, lint, test, and build steps. `npm run data:links` is the
same catalog job command; use `--report reports/catalog-report.md` to write the Markdown copy.
Locally the e2e command builds the site and serves `out/` on port 4173; CI does the same with one
worker, two retries, and the GitHub reporter.
