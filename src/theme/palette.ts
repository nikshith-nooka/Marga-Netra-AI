// Ledger theme, Marga-Netra amber accent (#9A5B00 light, #FF9B0B dark). Each scale has a light and a dark version;
// the dark one runs the other way (50 is darkest), so `bg-blue-600 text-white` is an accent button in both modes.
// The app's old Tailwind colour names point at these scales (src/index.css): slate/gray = neutral,
// blue/indigo/cyan/sky/purple = accent, red/rose = danger, green/emerald/teal = ok, yellow/amber/orange = warn,
// white = card surface, snow = fixed #fff.
// The shared warn scale is #9A5B00, the same as this accent, so here warn is shifted toward yellow (olive-gold) to
// keep warnings and the accent apart. tests/contrast.test.ts checks the pairs the screens use, in both modes.
export const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;

export const PALETTE = {
  light: {
    neutral: ['#F7F7F5', '#EFEFEC', '#E3E4E1', '#C9CBC7', '#636873', '#585D67', '#4A4F59', '#353941', '#23262C', '#16181D', '#0E0F12'],
    accent: ['#FBF3E6', '#F6E3C2', '#EDC888', '#E0A64A', '#B06A04', '#9A5B00', '#9A5B00', '#7E4A00', '#633A00', '#4A2B00', '#2C1A00'],
    danger: ['#FCE9E6', '#F9D5CF', '#F2B1A7', '#E8877A', '#C8402F', '#B42318', '#B42318', '#96190F', '#7A150D', '#5E110B', '#3A0A06'],
    ok: ['#E8F4E9', '#D1EAD3', '#A7D6AB', '#72BC78', '#3D8F44', '#2E7D32', '#2E7D32', '#23652A', '#1C5021', '#153D19', '#0B220E'],
    warn: ['#FCF8DC', '#F8EFB5', '#F0DF72', '#E3C935', '#A88A00', '#7A6400', '#6E5A00', '#5E4D00', '#4C3E00', '#3A3000', '#231D00'],
    surface: '#FFFFFF',
  },
  dark: {
    neutral: ['#111317', '#1E2127', '#2A2E35', '#3A3F47', '#959BA6', '#A0A5AF', '#A9AEB8', '#C4C8CF', '#DADCE0', '#ECEDEF', '#F6F6F7'],
    accent: ['#2A1A04', '#36220A', '#4D310C', '#714812', '#E88A06', '#FF9B0B', '#FF9B0B', '#FFB042', '#FFC673', '#FFDDA8', '#FFEFD6'],
    danger: ['#401C18', '#4E221D', '#6A2E27', '#8F3E33', '#F07A6A', '#FF8A7A', '#FF8A7A', '#FFA396', '#FFC0B6', '#FFDCD6', '#FFEEEB'],
    ok: ['#14261A', '#1A3322', '#22472D', '#2F6A3E', '#4FB466', '#59C25F', '#59C25F', '#7AD07F', '#A0DFA3', '#C7EEC9', '#E4F7E5'],
    warn: ['#26210A', '#312B0C', '#463D10', '#665914', '#D9C12A', '#EED544', '#EED544', '#F3DF6E', '#F7E89A', '#FAF1C4', '#FDF9E3'],
    surface: '#181B20',
  },
} as const;

// Scenes drawn on a fixed dark backdrop (the night map, the globe in space, dark panels) carry the class `night`:
// light-mode values, so `bg-slate-900` stays dark in both themes, with the 300/400/500 text steps brightened so
// that text on those dark surfaces passes AA.
export const NIGHT = {
  neutral: { 400: '#A9AEB8', 500: '#959BA6' },
  accent: { 300: '#FFC673', 400: '#FFB042', 500: '#FF9B0B' },
  danger: { 300: '#FFC0B6', 400: '#FF8A7A' },
  ok: { 300: '#A0DFA3', 400: '#59C25F' },
  warn: { 300: '#F7E89A', 400: '#EED544', 500: '#EED544' },
} as const;

/** The value of a scale step in a mode ('night' = light values with the NIGHT overrides). */
export function colorOf(mode: 'light' | 'dark' | 'night', name: string): string {
  if (name === 'white') return PALETTE[mode === 'night' ? 'light' : mode].surface;
  const [scale, stepText] = name.split('-');
  const step = Number(stepText) as (typeof STEPS)[number];
  if (mode === 'night') {
    const o = (NIGHT as Record<string, Record<number, string>>)[scale]?.[step];
    if (o) return o;
  }
  return PALETTE[mode === 'night' ? 'light' : mode][scale as keyof typeof ALIASES][STEPS.indexOf(step)];
}

export const ALIASES = {
  neutral: ['slate', 'gray', 'zinc', 'neutral', 'stone'],
  accent: ['blue', 'indigo', 'cyan', 'sky', 'purple', 'violet', 'fuchsia'],
  danger: ['red', 'rose', 'pink'],
  ok: ['green', 'emerald', 'lime', 'teal'],
  warn: ['yellow', 'amber', 'orange'],
} as const;

/** The CSS that src/index.css carries between its THEME markers (tests/contrast.test.ts checks they match). */
export function themeCss(): string {
  const vars = (mode: 'light' | 'dark') =>
    [`  --surface: ${PALETTE[mode].surface};`, ...Object.keys(ALIASES).flatMap((scale) =>
      PALETTE[mode][scale as keyof typeof ALIASES].map((hex, i) => `  --${scale}-${STEPS[i]}: ${hex};`))].join('\n');
  const theme = Object.entries(ALIASES).flatMap(([scale, names]) =>
    names.flatMap((n) => STEPS.map((s) => `  --color-${n}-${s}: var(--${scale}-${s});`)));
  return [
    '@theme inline {',
    '  --color-white: var(--surface);',
    '  --color-snow: #fff;',
    ...theme,
    '}',
    `:root, .light {\n${vars('light')}\n}`,
    `.dark {\n${vars('dark')}\n}`,
    `.dark .light {\n${vars('light')}\n}`,
    `.night, .dark .night {\n${vars('light')}\n${Object.entries(NIGHT).flatMap(([scale, o]) => Object.entries(o).map(([st, hex]) => `  --${scale}-${st}: ${hex};`)).join('\n')}\n  color-scheme: dark;\n}`,
  ].join('\n');
}
