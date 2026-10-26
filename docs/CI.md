# Continuous integration

`.github/workflows/ci.yml` is the merge gate. It runs on every pull request and on every push to a
long-lived branch (`main` and `dev`). With the branch protection described below, a pull request
cannot merge unless both jobs pass.

`.github/workflows/links.yml` runs the outbound link sweep on a schedule and on `workflow_dispatch`.
It is deliberately not part of the merge gate: a ~235-host external sweep is too flaky to block
unrelated pull requests.

## Jobs

| Job      | Steps                                                                           | What a failure means                            |
| -------- | ------------------------------------------------------------------------------- | ----------------------------------------------- |
| `verify` | install, lint, typecheck, data validation, catalog quality, tests, static build | The commit breaks a documented local gate       |
| `e2e`    | install, Playwright Chromium, e2e suite, static build                           | The built site does not serve the shell/catalog |

The `e2e` job runs the Playwright suite: shell and search behaviour, a theme and contrast sweep of
the home, tool, and category routes in light and dark, and one committed screenshot baseline per
route and theme. Baselines sit next to their spec in `e2e/*-snapshots/`; the snapshot path omits the
platform token so macOS and Linux compare against the same files, and `maxDiffPixelRatio` in
`playwright.config.ts` absorbs font rasterisation drift. Update them deliberately with
`npm run build && npx playwright test --update-snapshots` and review the images in the pull request.

`npm run verify` is the same gate run locally. `npm run test:e2e` is the same suite the `e2e`
job runs. `npm run data:check` is the catalog quality gate inside `verify`: it fails on a schema
violation, a duplicate slug or name, or missing provenance.

Every step is an ordinary command. A non-zero exit fails the job, and a failed job fails the
workflow: there is no `continue-on-error` and no `|| true` in the workflow.

## Required checks

Protect every long-lived branch. Approved work is merged into `dev`, and `main` only receives
releases, so both branches need the same gate. Add a branch protection rule with `verify` and `e2e`
as required status checks for each of `dev` and `main`:

1. Repository **Settings → Branches → Add branch protection rule** for `dev`, then repeat for
   `main`.
2. Enable **Require status checks to pass before merging**.
3. Select `verify` and `e2e` (they appear after the first workflow run on a pull request).
4. Optionally enable **Require branches to be up to date before merging**.

With those checks required, a pull request that introduces a type error fails `verify` at the
Typecheck step and cannot merge into either branch. Keep the jobs unsplit: one required context
covers lint, typecheck, catalog quality, unit tests, and build; `e2e` covers the built site.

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

The `links` job always uploads `reports/catalog-report.md` as the `catalog-report` artifact for
seven days and appends it to the workflow step summary, so a failing link check is readable without
digging into the logs.

## Catalog report

The merge gate runs `npm run data:check` in the `verify` job. It prints the offline catalog quality
report and fails the job on a schema violation, a duplicate slug or name, or missing `sourceUrl` or
`verifiedAt` provenance.

`.github/workflows/links.yml` runs the full report, `npm run data:links -- --max-dead 5 --report
reports/catalog-report.md`, daily at 07:00 UTC and on `workflow_dispatch`. It prints the report to
the job log, writes the Markdown copy that the workflow uploads, and appends the same Markdown to
`$GITHUB_STEP_SUMMARY`. The link check fails the job when more than five outbound URLs are dead.

It reports, but does not fail on, alternatives not verified in 180 days and paid tools with fewer
than two alternatives. Staleness is rendered as a count plus the ten oldest entries, each naming its
entry and `verifiedAt` field.

The link check sends `HEAD` with an 8-second timeout and follows redirects. A host that rejects
`HEAD` gets a ranged `GET`. Only a 404, a 410, a DNS failure, or a connect failure counts as dead.
Timeouts, 5xx responses, 405, 401, 403, 429, and other unexpected statuses are recorded as skipped
with a reason, listed with their entry and field, and excluded from the threshold. Reviewed
exceptions live in `DEFAULT_ALLOWED_HOSTS` in `src/lib/link-check.ts`, each with a reason and a
review date, and `--allow-host host=reason` covers a one-off run. Allowlisting a host hides a real
dead link, so understand a failure before adding it.

Add `--report reports/catalog-report.md` to either command to write a Markdown copy locally. The
report directory is generated output and is not committed.

## Deployment workflow

`.github/workflows/deploy.yml` is separate from the merge gate. It runs on every pull request and
on pushes to `main`, repeats `npm run verify`, and only then uploads the built `out/` directory to
Cloudflare Pages with Wrangler.

| Event                       | Result                                                         |
| --------------------------- | -------------------------------------------------------------- |
| Push to `main`              | Production deploy at `https://freealternatives.prayush.dev`    |
| Manual dispatch on `main`   | Production deploy; the refresh workflow uses this path         |
| Pull request from this repo | Preview alias on the branch plus a comment on the pull request |
| Pull request from a fork    | No deploy; fork runs do not receive repository secrets         |

The deploy job has `contents: read` and `pull-requests: write`. Its concurrency group cancels a
superseded preview run and queues production runs, so the newest `main` commit wins. It stops before
uploading if `npm run verify` fails.

## Refresh workflow

`.github/workflows/refresh.yml` keeps `data/stats.json` current. It runs daily at 06:00 UTC and on
`workflow_dispatch`, has `contents: write` and `actions: write`, and uses only the repository-scoped
`GITHUB_TOKEN`.

| Step     | What it does                                                                        |
| -------- | ----------------------------------------------------------------------------------- |
| Install  | `npm ci --include=dev`                                                              |
| Refresh  | `npm run refresh` fetches GitHub metadata, with backoff for rate limits             |
| Validate | `npm run data:validate` checks the catalog and the generated stats file             |
| Commit   | Stages only `data/stats.json`, commits when it changed, and pushes; no-op exits 0   |
| Deploy   | Dispatches `deploy.yml` on `main` when the file changed; a no-op dispatches nothing |

A validation failure stops the workflow before the commit step, so invalid output never reaches the
branch. A failed refresh writes nothing and leaves the previous stats file intact: that covers a
malformed payload, a rejected token (401 or a non-rate-limit 403), an exhausted rate limit, and a run
in which every repository request fails. The workflow fails loudly instead of committing an all-error
stats file.

The commit is pushed with `GITHUB_TOKEN`, and GitHub does not start `push`-triggered workflows for
such commits, so neither `ci.yml` nor `deploy.yml` runs for the push itself. When the commit step
reports that it changed the file on `main`, the workflow therefore runs `gh workflow run deploy.yml
--ref main`, which needs `actions: write` in addition to `contents: write`. `workflow_dispatch` is
exempt from the token recursion rule, so the deploy starts against the new `main` head and publishes
the refreshed stats. A no-op run, or a manual refresh on a branch other than `main`, dispatches
nothing. The job does not run `npm run verify`: pull requests and the deploy workflow own the full
gate, and the refresh only writes one validated data file.

## Cost and secrets

- GitHub-hosted `ubuntu-latest` runners on the repository's free Actions allowance.
- `ci.yml` uses no secret; it only reads the repository and sets `permissions: contents: read`.
- `deploy.yml` reads `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from repository secrets.
  Neither value is committed; both are documented in `README.md`.
- `refresh.yml` uses only the built-in `GITHUB_TOKEN`: `contents: write` to push the refreshed
  `data/stats.json` and `actions: write` to dispatch `deploy.yml`. No custom secret is created.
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

`npm run verify` combines the typecheck, lint, test, and build steps. `npm run data:check` is the
merge-gate catalog command; `npm run data:links` is the daily workflow command. Use
`--report reports/catalog-report.md` to write the Markdown copy. Locally the e2e command builds the
site and serves `out/` on port 4173; CI does the same with one worker, two retries, and the GitHub
reporter.
