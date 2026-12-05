import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const tokens = readFileSync(new URL('./design-tokens.css', import.meta.url), 'utf8');

describe('design-token theme contrast', () => {
  it.each([
    ['night primary text', '--et-color-mist-100', '--et-color-night-900', 7],
    ['night secondary text', '--et-color-mist-400', '--et-color-night-900', 4.5],
    ['night tertiary text', '--et-color-mist-500', '--et-color-night-900', 4.5],
    ['night accent text', '--et-color-violet-400', '--et-color-night-900', 4.5],
    ['night focus ring', '--et-color-teal-300', '--et-color-night-900', 3],
    ['reading body text', '--et-color-parchment-100', '--et-color-indigo-850', 7],
    ['panel positive text', '--et-color-teal-300', '--et-color-indigo-800', 4.5],
    ['panel danger text', '--et-color-rose-400', '--et-color-indigo-800', 4.5],
    ['panel gold text', '--et-color-gold-400', '--et-color-indigo-800', 4.5],
    ['accent button label', '--et-color-night-950', '--et-color-violet-400', 4.5],
  ])('%s meets its WCAG contrast contract', (_label, foreground, background, minimum) => {
    expect(contrast(requireHex(foreground), requireHex(background))).toBeGreaterThanOrEqual(
      minimum,
    );
  });

  it('overrides semantic colors only inside the three reading-theme pages', () => {
    const paperTheme = tokens.match(
      /\.dialogue-room,\s*\.quest-board-page,\s*\.adventure-page\s*\{(?<body>[^}]+)\}/,
    );
    expect(paperTheme?.groups?.['body']).toContain(
      '--color-text-primary: var(--et-color-parchment-100)',
    );
    expect(paperTheme?.groups?.['body']).toContain('--color-focus-ring: var(--et-color-teal-300)');
  });
});

function requireHex(name: string): string {
  const match = tokens.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (match?.[1] === undefined) throw new TypeError(`Missing ${name} primitive`);
  return match[1];
}

function contrast(foreground: string, background: string): number {
  const lighter = Math.max(luminance(foreground), luminance(background));
  const darker = Math.min(luminance(foreground), luminance(background));
  return (lighter + 0.05) / (darker + 0.05);
}

function luminance(hex: string): number {
  const channel = (offset: number) => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const red = channel(1);
  const green = channel(3);
  const blue = channel(5);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}
