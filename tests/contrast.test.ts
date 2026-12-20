import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { colorOf, PALETTE, themeCss } from '../src/theme/palette';

// WCAG 2.x contrast of the text and fill pairs the screens use (AA: 4.5 for text), in light mode, dark mode and the
// `night` scenes (the night map, the globe and dark panels, dark in both modes).
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const on = (texts: string[], backs: string[]) => texts.flatMap((t) => backs.map((b) => [t, b] as [string, string]));

// [text, background] as the light and dark screens use them (theme-aware: the scales flip in dark mode).
const PAIRS: [string, string][] = [
  ...on(['neutral-400', 'neutral-500', 'neutral-600', 'neutral-700', 'neutral-800', 'neutral-900'], ['white', 'neutral-50', 'neutral-100']),
  ...on(['accent-600', 'accent-700', 'accent-800'], ['white', 'neutral-50', 'accent-50']),
  ...on(['white'], ['accent-500', 'accent-600', 'accent-700', 'neutral-800', 'neutral-900', 'danger-600', 'ok-600', 'warn-500', 'warn-600']),
  ...on(['danger-600', 'danger-700', 'danger-800'], ['white', 'danger-50']),
  ...on(['ok-600', 'ok-700', 'ok-800'], ['white', 'ok-50']),
  ...on(['warn-600', 'warn-700', 'warn-800'], ['white', 'warn-50']),
  ...on(['neutral-950'], ['warn-200', 'warn-300', 'accent-300']), // the yellow and amber pill buttons
];
// Text on the dark night surfaces (slate-800/900/950 backgrounds), as the Live Radar, globe and dark panels use it.
const NIGHT_PAIRS: [string, string][] = on(
  ['white', 'neutral-200', 'neutral-300', 'neutral-400', 'accent-300', 'accent-400', 'ok-300', 'ok-400', 'warn-300', 'warn-400', 'danger-300', 'danger-400'],
  ['neutral-800', 'neutral-900', 'neutral-950'],
).filter(([t]) => t !== 'white').concat([['neutral-50', 'neutral-900'], ['neutral-950', 'warn-300'], ['neutral-950', 'warn-500'], ['neutral-950', 'accent-500'], ['neutral-950', 'accent-300']]);

describe('Ledger Marga-Netra palette meets WCAG AA', () => {
  for (const mode of ['light', 'dark'] as const) {
    it(`${mode}: every text pair is at least 4.5:1`, () => {
      const failing = PAIRS.map(([t, b]) => [`${t} on ${b}`, ratio(colorOf(mode, t), colorOf(mode, b))] as const).filter(([, r]) => r < 4.5);
      expect(failing.map(([n, r]) => `${n} ${r.toFixed(2)}`)).toEqual([]);
    });
  }
  it('night scenes: every text pair is at least 4.5:1', () => {
    const failing = NIGHT_PAIRS.map(([t, b]) => [`${t} on ${b}`, ratio(colorOf('night', t), colorOf('night', b))] as const).filter(([, r]) => r < 4.5);
    expect(failing.map(([n, r]) => `${n} ${r.toFixed(2)}`)).toEqual([]);
  });
  it('uses the Marga-Netra accent and the shared error colours', () => {
    expect([PALETTE.light.accent[6], PALETTE.dark.accent[6]]).toEqual(['#9A5B00', '#FF9B0B']);
    expect([PALETTE.light.danger[6], PALETTE.dark.danger[6]]).toEqual(['#B42318', '#FF8A7A']);
    expect([PALETTE.light.neutral[0], PALETTE.light.surface, PALETTE.dark.neutral[0], PALETTE.dark.surface]).toEqual(['#F7F7F5', '#FFFFFF', '#111317', '#181B20']);
  });
  it('warn is not the accent (the shared warn-500 equals this accent, so warn moved toward yellow)', () => {
    for (const mode of ['light', 'dark'] as const) expect(PALETTE[mode].warn).not.toContain(PALETTE[mode].accent[5]);
  });
  it('src/index.css carries exactly the generated theme', () => {
    const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
    expect(css).toContain(themeCss());
  });
});
