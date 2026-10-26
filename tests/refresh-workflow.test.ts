import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const workflow = readFileSync(new URL('../.github/workflows/refresh.yml', import.meta.url), 'utf8');
const packageJson = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as { scripts: Record<string, string> };

const runCommands = [...workflow.matchAll(/^\s*run:\s*(.+)$/gm)].flatMap((match) => {
  const command = match[1];
  return command ? [command.trim()] : [];
});

describe('refresh workflow', () => {
  it('runs daily at 06:00 UTC and on demand', () => {
    expect(workflow).toMatch(/^\s{2}schedule:\s*$/m);
    expect(workflow).toMatch(/cron:\s*'0 6 \* \* \*'/);
    expect(workflow).toMatch(/^\s{2}workflow_dispatch:\s*$/m);
  });

  it('may push the refreshed stats file back to the repository', () => {
    expect(workflow).toMatch(/^\s{2}contents:\s*write\s*$/m);
    expect(workflow).toContain('actions/checkout@v4');
    expect(workflow).toContain('git push');
  });

  it('installs from the lockfile with dev dependencies and the pinned Node version', () => {
    expect(runCommands).toContain('npm ci --include=dev');
    expect(workflow).toContain('node-version-file: .nvmrc');
  });

  it('uses the repository-scoped workflow token and no custom secret', () => {
    expect(workflow).toContain('GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}');

    const secrets = [
      ...new Set([...workflow.matchAll(/secrets\.([A-Za-z0-9_]+)/g)].map((match) => match[1])),
    ];

    expect(secrets).toEqual(['GITHUB_TOKEN']);
  });

  it('runs the refresh and validates the result before committing', () => {
    expect(runCommands).toContain('npm run refresh');
    expect(runCommands).toContain('npm run data:validate');

    const refreshIndex = workflow.indexOf('npm run refresh');
    const validationIndex = workflow.indexOf('npm run data:validate');
    const commitIndex = workflow.indexOf('git commit');

    expect(refreshIndex).toBeGreaterThan(-1);
    expect(validationIndex).toBeGreaterThan(refreshIndex);
    expect(commitIndex).toBeGreaterThan(validationIndex);
  });

  it('commits only the stats file and skips a no-op run', () => {
    expect(workflow).toContain('git status --porcelain -- data/stats.json');
    expect(workflow).toContain('exit 0');
    expect(workflow).toContain('git add data/stats.json');
    expect(workflow).toContain('git commit -m "chore(data): refresh catalog metadata"');
  });

  it('triggers the production deploy after a changed commit via an exempt dispatch', () => {
    expect(workflow).toMatch(/^\s{2}actions:\s*write\s*$/m);
    expect(workflow).toContain("steps.commit.outputs.changed == 'true'");
    expect(workflow).toContain("github.ref == 'refs/heads/main'");
    expect(workflow).toContain('gh workflow run deploy.yml --ref main');
    expect(workflow.indexOf('git push')).toBeLessThan(
      workflow.indexOf('gh workflow run deploy.yml'),
    );
  });

  it('fails loudly instead of ignoring errors', () => {
    expect(workflow).not.toMatch(/continue-on-error:\s*true/);
    expect(workflow).not.toMatch(/\|\|\s*true/);
  });

  it('exposes the local refresh command used by the workflow', () => {
    expect(packageJson.scripts.refresh).toBe('node scripts/refresh.ts');
  });
});
