import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const sourceDirectory = join(process.cwd(), 'src');

function reactSources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) return reactSources(path);

    return entry.name.endsWith('.tsx') && !entry.name.endsWith('.test.tsx') ? [path] : [];
  });
}

const sources = [
  ...reactSources(sourceDirectory),
  join(sourceDirectory, 'utils', 'dashboardSelectors.ts'),
  join(sourceDirectory, 'utils', 'typography.ts'),
];

describe('UI design tokens', () => {
  it('uses the shared color palette throughout React and UI style helpers', () => {
    const rawColor = /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})\b|\b(?:rgba?|hsla?|oklch|oklab)\(/gi;
    const paletteClass = /\b(?:text|bg|border(?:-[trblxy])?|ring|fill|stroke|from|via|to|divide|placeholder|outline|accent|shadow)-(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d+)\b/g;
    const namedPaint = /\b(?:color|background(?:Color)?|fill|stroke|stopColor)\s*[:=]\s*['"](?:white|black|red|green|blue|gray|yellow|orange|pink)['"]/gi;
    const css = readFileSync(join(sourceDirectory, 'index.css'), 'utf8');
    const colorTokens = new Set([...css.matchAll(/--color-([\w-]+)\s*:/g)].map(match => match[1]));

    const violations = sources.flatMap(path => {
      const source = readFileSync(path, 'utf8');
      const raw = [...source.matchAll(rawColor), ...source.matchAll(paletteClass), ...source.matchAll(namedPaint)];
      const missing = [...source.matchAll(/var\(--color-([\w-]+)\)/g)]
        .filter(match => !colorTokens.has(match[1]));

      return [...raw, ...missing].map(match => `${relative(sourceDirectory, path)}: ${match[0]}`);
    });

    expect(violations).toEqual([]);
  });
});
