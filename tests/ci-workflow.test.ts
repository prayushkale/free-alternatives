import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const workflowPath = fileURLToPath(new URL('../.github/workflows/ci.yml', import.meta.url));
const workflow = existsSync(workflowPath) ? readFileSync(workflowPath, 'utf8') : '';

const runCommands = [...workflow.matchAll(/^\s*run:\s*(.+)$/gm)].flatMap((match) => {
  const command = match[1];
  return command ? [command.trim()] : [];
});

describe('CI workflow', () => {
  it('runs on every pull request and on pushes to every long-lived branch', () => {
    expect(workflow).toMatch(/^on:\s*$/m);
    expect(workflow).toMatch(/^\s{2}pull_request:\s*$/m);
    expect(workflow).toMatch(/^\s{2}push:\s*$/m);

    const pushBranches = workflow
      .match(/^\s{4}branches:\s*\[([^\]]+)\]\s*$/m)?.[1]
      ?.split(',')
      .map((branch) => branch.trim());

    expect(pushBranches).toEqual(expect.arrayContaining(['main', 'dev']));
  });

  it('installs from the lockfile with dev dependencies', () => {
    expect(runCommands).toContain('npm ci --include=dev');
  });

  it('fails on lint, typecheck, unit test, build, catalog, or e2e failures', () => {
    for (const command of [
      'npm run lint',
      'npm run typecheck',
      'npm run data:validate',
      'npm run data:check',
      'npm test',
      'npm run build',
      'npm run test:e2e',
    ]) {
      expect(runCommands, `CI must run ${command}`).toContain(command);
    }

    expect(workflow).not.toMatch(/continue-on-error:\s*true/);
  });

  it('does not run the flaky outbound link sweep on pull requests', () => {
    expect(runCommands.some((command) => command.includes('data:links'))).toBe(false);
  });

  it('uploads the Playwright artifacts that CI actually writes', () => {
    expect(workflow).toMatch(/^\s*path:\s*test-results\/\s*$/m);
    expect(workflow).not.toMatch(/^\s*path:\s*playwright-report\/\s*$/m);
    expect(workflow).not.toMatch(/^\s*path:\s*reports\/catalog-report\.md\s*$/m);
  });

  it('uses the pinned Node version and caches dependencies', () => {
    expect(workflow).toContain('node-version-file: .nvmrc');
    expect(workflow).toContain('cache: npm');
    expect(workflow).toContain("hashFiles('package.json', 'package-lock.json', '.nvmrc')");
  });
});
