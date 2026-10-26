import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const workflow = readFileSync(new URL('../.github/workflows/links.yml', import.meta.url), 'utf8');

const runCommands = [...workflow.matchAll(/^\s*run:\s*(.+)$/gm)].flatMap((match) => {
  const command = match[1];
  return command ? [command.trim()] : [];
});

describe('links workflow', () => {
  it('runs daily and on demand, not on pull requests', () => {
    expect(workflow).toMatch(/^\s{2}schedule:\s*$/m);
    expect(workflow).toMatch(/cron:\s*'0 7 \* \* \*'/);
    expect(workflow).toMatch(/^\s{2}workflow_dispatch:\s*$/m);
    expect(workflow).not.toMatch(/^\s{2}pull_request:\s*$/m);
  });

  it('only reads the repository', () => {
    expect(workflow).toMatch(/^\s{2}contents:\s*read\s*$/m);
  });

  it('installs from the lockfile with the pinned Node version', () => {
    expect(runCommands).toContain('npm ci --include=dev');
    expect(workflow).toContain('node-version-file: .nvmrc');
    expect(workflow).toContain('cache: npm');
  });

  it('runs the link sweep with the agreed threshold and writes the report', () => {
    expect(runCommands).toContain(
      'npm run data:links -- --max-dead 5 --report reports/catalog-report.md',
    );
  });

  it('publishes the report to the step summary and keeps the artifact', () => {
    expect(workflow).toContain('$GITHUB_STEP_SUMMARY');
    expect(workflow).toContain('cat reports/catalog-report.md');
    expect(workflow).toMatch(/^\s*path:\s*reports\/catalog-report\.md\s*$/m);
    expect(workflow).toContain('actions/upload-artifact@v4');
  });

  it('fails loudly instead of ignoring errors', () => {
    expect(workflow).not.toMatch(/continue-on-error:\s*true/);
    expect(workflow).not.toMatch(/\|\|\s*true/);
  });
});
