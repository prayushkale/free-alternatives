import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type PackageJson = {
  scripts: Record<string, string>;
  dependencies: Record<string, string>;
};

const config = readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8');
const pkg = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as PackageJson;

describe('static export', () => {
  it('configures Next.js to emit a static site', () => {
    expect(config).toMatch(/output:\s*'export'/);
  });

  it('has no server runtime and builds through Next.js', () => {
    expect(pkg.scripts.build).toBe('next build');
    expect(pkg.dependencies).not.toHaveProperty('astro');
  });

  it('runs typecheck and lint as part of verify', () => {
    expect(pkg.scripts.typecheck).toBe('next typegen && tsc --noEmit');
    expect(pkg.scripts.lint).toBe('eslint .');
    expect(pkg.scripts.verify).toContain('npm run typecheck');
    expect(pkg.scripts.verify).toContain('npm run lint');
  });
});
