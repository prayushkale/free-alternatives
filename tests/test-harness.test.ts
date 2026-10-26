import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type PackageJson = {
  scripts: Record<string, string>;
  devDependencies: Record<string, string>;
};

const pkg = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as PackageJson;
const playwrightConfig = readFileSync(new URL('../playwright.config.ts', import.meta.url), 'utf8');

describe('test harness', () => {
  it('runs the unit suite with Vitest', () => {
    expect(pkg.scripts.test).toBe('vitest run');
    expect(pkg.devDependencies).toHaveProperty('vitest');
  });

  it('builds the static site before the Playwright smoke suite', () => {
    expect(pkg.scripts['test:e2e']).toBe('npm run build && playwright test');
    expect(pkg.devDependencies).toHaveProperty('@playwright/test');
  });

  it('runs Playwright headless for display-free CI', () => {
    expect(playwrightConfig).toMatch(/headless:\s*true/);
  });
});
