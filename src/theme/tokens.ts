/** Design tokens. Phase 6 adds the dark palette from the same names. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { row: 12, card: 20, tile: 24, pill: 999 } as const;

/** One family (system font), four sizes plus a display size for balances. */
export const fontSize = { caption: 13, body: 16, title: 20, heading: 28, display: 40 } as const;

export const colors = {
  background: '#F7F7FA',
  surface: '#FFFFFF',
  surfaceMuted: '#EFEFF4',
  text: '#111114',
  textMuted: '#5E6068',
  border: '#E4E4EA',
  accent: '#3D5AFE',
  accentSoft: '#F0F2FF',
  moneyIn: '#107A42',
  overBudget: '#BF2626',
  warning: '#9A5B00',
  warningSoft: '#FFF3DC',
  errorSoft: '#FDECEC',
  successSoft: '#E6F4EC',
  onAccent: '#FFFFFF',
} as const;

/**
 * Ten preset pocket colours. `bg` is the tile, `fg` is text on it; every pair passes WCAG AA
 * for body text (checked in src/theme/__tests__/tokens.test.ts).
 */
export const pocketColors = {
  green: { bg: '#DDF3E4', fg: '#0F5132' },
  amber: { bg: '#FFF0C7', fg: '#6B4A00' },
  blue: { bg: '#DCEAFF', fg: '#0B3D91' },
  rose: { bg: '#FFE0E6', fg: '#8A1538' },
  teal: { bg: '#D5F2F0', fg: '#0B5550' },
  slate: { bg: '#E6E8EE', fg: '#2F3442' },
  purple: { bg: '#ECE3FF', fg: '#4B2A8C' },
  orange: { bg: '#FFE4D1', fg: '#7A3300' },
  pink: { bg: '#FCE1F3', fg: '#7D1A5F' },
  indigo: { bg: '#E0E4FF', fg: '#28307A' },
} as const;
export type PocketColor = keyof typeof pocketColors;

export function pocketColor(name: string | null | undefined) {
  return pocketColors[(name ?? 'slate') as PocketColor] ?? pocketColors.slate;
}

/** Minimum tap target size in points. */
export const minTap = 44;

/**
 * Cap on system text scaling for large type. Body text scales without limit;
 * headings stop at this multiplier so single words never break mid-word on small screens.
 */
export const maxFontScale = { heading: 1.8, display: 1.6 } as const;

/** Above this system font scale, rows stack the amount under the name instead of beside it. */
export const stackedRowFontScale = 1.6;
