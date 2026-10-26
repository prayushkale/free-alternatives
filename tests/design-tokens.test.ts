import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const srcDir = fileURLToPath(new URL('../src/', import.meta.url));
const designDoc = readFileSync(new URL('../DESIGN.md', import.meta.url), 'utf8');
const tokensFile = join(srcDir, 'styles/tokens.css');
const tokensSource = readFileSync(tokensFile, 'utf8');
const checkedExtensions = ['.css', '.ts', '.tsx'];

const semanticColourTokens = [
  'surface',
  'surface-subtle',
  'surface-raised',
  'text',
  'text-muted',
  'border',
  'accent',
  'accent-contrast',
  'accent-wash',
  'focus-ring',
  'success',
  'success-wash',
  'warning',
  'warning-wash',
  'danger',
  'danger-wash',
];

const contrastPairs: Array<[foreground: string, background: string, minimum: number]> = [
  ['text', 'surface', 4.5],
  ['text', 'surface-subtle', 4.5],
  ['text', 'surface-raised', 4.5],
  ['text', 'accent-wash', 4.5],
  ['text-muted', 'surface', 4.5],
  ['text-muted', 'surface-subtle', 4.5],
  ['text-muted', 'surface-raised', 4.5],
  ['text-muted', 'accent-wash', 4.5],
  ['border', 'surface', 3],
  ['border', 'surface-subtle', 3],
  ['border', 'surface-raised', 3],
  ['accent', 'surface', 4.5],
  ['accent', 'surface-raised', 4.5],
  ['accent-contrast', 'accent', 4.5],
  ['focus-ring', 'surface', 3],
  ['success', 'surface', 4.5],
  ['success', 'success-wash', 4.5],
  ['warning', 'surface', 4.5],
  ['warning', 'warning-wash', 4.5],
  ['danger', 'surface', 4.5],
  ['danger', 'danger-wash', 4.5],
];

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) {
      return sourceFiles(path);
    }

    return checkedExtensions.some((extension) => entry.name.endsWith(extension)) ? [path] : [];
  });
}

function declarationBlock(source: string, selector: string): string {
  const start = source.indexOf(selector);

  if (start === -1) {
    throw new Error(`${selector} block is missing from tokens.css`);
  }

  const open = source.indexOf('{', start);
  const close = source.indexOf('}', open);

  if (open === -1 || close === -1) {
    throw new Error(`${selector} block is not closed in tokens.css`);
  }

  return source.slice(open + 1, close);
}

function declarations(block: string): Map<string, string> {
  return new Map(
    [...block.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map((match) => [
      match[1] ?? '',
      match[2]?.trim() ?? '',
    ]),
  );
}

function tokenValue(tokens: Map<string, string>, name: string, theme: string): string {
  const value = tokens.get(`--${name}`);

  if (!value) {
    throw new Error(`--${name} is missing its ${theme} value in tokens.css`);
  }

  return value;
}

function relativeLuminance(hexColour: string): number {
  const channels = hexColour.replace('#', '').match(/.{2}/g) ?? [];

  if (channels.length !== 3) {
    throw new Error(`Expected a six-digit hex colour, received ${hexColour}`);
  }

  const [red = '00', green = '00', blue = '00'] = channels;
  const linearise = (channel: string) => {
    const value = parseInt(channel, 16) / 255;

    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };

  return 0.2126 * linearise(red) + 0.7152 * linearise(green) + 0.0722 * linearise(blue);
}

function contrastRatio(first: string, second: string): number {
  const lighter = Math.max(relativeLuminance(first), relativeLuminance(second));
  const darker = Math.min(relativeLuminance(first), relativeLuminance(second));

  return (lighter + 0.05) / (darker + 0.05);
}

describe('design tokens', () => {
  const lightTokens = declarations(declarationBlock(tokensSource, ':root'));
  const darkTokens = declarations(declarationBlock(tokensSource, '[data-theme'));
  const themeTokens = declarations(declarationBlock(tokensSource, '@theme'));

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

  it('defines a light value, a dark value, and a Tailwind utility per semantic colour', () => {
    for (const token of semanticColourTokens) {
      const light = tokenValue(lightTokens, token, 'light');
      const dark = tokenValue(darkTokens, token, 'dark');

      expect(light, `--${token} light value`).toMatch(/^#[0-9a-f]{6}$/i);
      expect(dark, `--${token} dark value`).toMatch(/^#[0-9a-f]{6}$/i);
      expect(themeTokens.get(`--color-${token}`), `--color-${token} Tailwind mapping`).toBe(
        `var(--${token})`,
      );
      expect(designDoc, `--color-${token} missing from DESIGN.md`).toContain(`--color-${token}`);
      expect(designDoc, `${light} missing from DESIGN.md`).toContain(light);
      expect(designDoc, `${dark} missing from DESIGN.md`).toContain(dark);
    }
  });

  it('keeps every contrast pair at or above its WCAG threshold in both themes', () => {
    for (const [theme, tokens] of [
      ['light', lightTokens],
      ['dark', darkTokens],
    ] as const) {
      for (const [foreground, background, minimum] of contrastPairs) {
        const ratio = contrastRatio(
          tokenValue(tokens, foreground, theme),
          tokenValue(tokens, background, theme),
        );

        expect(
          ratio,
          `${theme}: ${foreground} on ${background} is ${ratio.toFixed(2)}:1, expected at least ${minimum}:1`,
        ).toBeGreaterThanOrEqual(minimum);
      }
    }
  });

  it('exposes the tokens to Tailwind through the theme block', () => {
    expect(tokensSource).toContain('@theme');
    expect(
      tokensSource,
      '@theme inline omits the --color-* custom properties that component CSS references',
    ).not.toContain('@theme inline');
    expect(themeTokens.get('--color-surface')).toBe('var(--surface)');
    expect(tokensSource).toMatch(/--font-body:\s*'/);
  });

  it('defines the documented non-colour tokens and keeps DESIGN.md in sync', () => {
    const requiredTokens = [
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
      expect(tokensSource, `${token} missing from tokens.css`).toContain(`${token}:`);
      expect(designDoc, `${token} missing from DESIGN.md`).toContain(token);
    }
  });
});
