import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const workflowPath = fileURLToPath(new URL('../.github/workflows/ci.yml', import.meta.url));
const workflow = existsSync(workflowPath) ? readFileSync(workflowPath, 'utf8') : '';

describe('CI workflow', () => {
  it('runs on every pull request and on pushes to main', () => {
    expect(workflow).toMatch(/^on:\s*$/m);
    expect(workflow).toMatch(/^\s{2}pull_request:\s*$/m);
    expect(workflow).toMatch(/^\s{2}push:\s*$/m);
    expect(workflow).toMatch(/^\s{4}branches:\s*\[main\]\s*$/m);
  });

  it('installs from the lockfile with dev dependencies', () => {
    expect(workflow).toContain('npm ci --include=dev');
  });

  it('fails on lint, typecheck, unit test, build, or e2e failures', () => {
    for (const command of [
      'npm run lint',
      'npm run typecheck',
      'npm run data:validate',
      'npm test',
      'npm run build',
      'npm run test:e2e',
    ]) {
      expect(workflow, `CI must run ${command}`).toContain(command);
    }

    expect(workflow).not.toMatch(/continue-on-error:\s*true/);
  });

  it('uses the pinned Node version and caches dependencies', () => {
    expect(workflow).toContain('node-version-file: .nvmrc');
    expect(workflow).toContain('cache: npm');
    expect(workflow).toContain("hashFiles('package.json', 'package-lock.json', '.nvmrc')");
  });
});
