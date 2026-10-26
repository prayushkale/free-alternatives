import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const srcDir = fileURLToPath(new URL('../src/', import.meta.url));
const designDoc = readFileSync(new URL('../DESIGN.md', import.meta.url), 'utf8');
const tokensFile = join(srcDir, 'styles/tokens.css');
const checkedExtensions = ['.css', '.ts', '.tsx'];

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) {
      return sourceFiles(path);
    }

    return checkedExtensions.some((extension) => entry.name.endsWith(extension)) ? [path] : [];
  });
}

describe('design tokens', () => {
  it('keeps every colour value inside tokens.css', () => {
    const offenders = sourceFiles(srcDir)
      .filter((file) => file !== tokensFile)
      .flatMap((file) => {
        const matches =
          readFileSync(file, 'utf8').match(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/g) ?? [];

        return matches.map((match) => `${relative(srcDir, file)}: ${match}`);
      });

    expect(offenders, 'Use a var(--color-*) token instead of a literal colour value').toEqual([]);
  });

  it('exposes the tokens to Tailwind through the theme block', () => {
    const tokens = readFileSync(tokensFile, 'utf8');

    expect(tokens).toContain('@theme');
    expect(tokens).toMatch(/--color-paper:\s*#/);
    expect(tokens).toMatch(/--font-body:\s*'/);
  });

  it('defines the documented tokens and keeps DESIGN.md in sync', () => {
    const tokens = readFileSync(tokensFile, 'utf8');
    const requiredTokens = [
      '--color-paper',
      '--color-surface',
      '--color-ink',
      '--color-ink-muted',
      '--color-rule',
      '--color-accent',
      '--color-accent-ink',
      '--color-free',
      '--color-free-wash',
      '--color-paid',
      '--color-paid-wash',
      '--font-display',
      '--font-body',
      '--font-mono',
      '--text-xs',
      '--text-sm',
      '--text-base',
      '--text-lg',
      '--text-xl',
      '--text-2xl',
      '--text-3xl',
      '--text-display',
      '--space-2',
      '--space-4',
      '--space-8',
      '--space-16',
      '--radius-sm',
      '--duration-fast',
      '--ease-out',
      '--container',
      '--measure',
      '--z-popover',
    ];

    for (const token of requiredTokens) {
      expect(tokens, `${token} missing from tokens.css`).toContain(`${token}:`);
      expect(designDoc, `${token} missing from DESIGN.md`).toContain(token);
    }
  });
});
