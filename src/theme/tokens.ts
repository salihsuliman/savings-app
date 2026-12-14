/** Design tokens. Components read colours through useTheme/makeStyles (./theme), never from here. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/** Screen edges and the gap between sections. */
export const layout = { gutter: 20, section: 28 } as const;

export const radius = { row: 16, input: 14, card: 22, tile: 22, pill: 999 } as const;

/** Inter for text, Inter Tight for numbers and headings. Loaded in src/app/_layout.tsx. */
export const font = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  display: 'InterTight_600SemiBold',
  displayMedium: 'InterTight_500Medium',
} as const;

/** Four text sizes, a display size for balances, and a small one for labels. */
export const fontSize = {
  small: 11,
  caption: 13,
  body: 16,
  title: 20,
  heading: 30,
  display: 44,
} as const;

const light = {
  background: '#F5F5F7',
  surface: '#FFFFFF',
  surfaceMuted: '#EEEEF2',
  text: '#0B0B0F',
  textMuted: '#62626D',
  border: '#E6E6EB',
  /** Accent for text, icons and thin lines. */
  accent: '#3D5AFE',
  /** Accent behind white text: buttons, selected chips. */
  accentFill: '#3D5AFE',
  accentSoft: '#EEF1FF',
  moneyIn: '#0E7A45',
  overBudget: '#C02626',
  warning: '#8F5500',
  warningSoft: '#FFF4E0',
  errorSoft: '#FDEDED',
  successSoft: '#E7F5EC',
  onAccent: '#FFFFFF',
  /** The empty part of a progress bar. */
  tileTrack: '#EEEEF2',
  /** Soft lift for cards on the background. */
  cardShadow: '0 1px 2px rgba(15, 15, 30, 0.04), 0 8px 24px rgba(15, 15, 30, 0.05)',
};
export type Colors = typeof light;

const dark: Colors = {
  background: '#0A0A0C',
  surface: '#17171A',
  surfaceMuted: '#232327',
  text: '#F5F5F7',
  textMuted: '#9C9CA7',
  border: '#2A2A2F',
  accent: '#A3B1FF',
  accentFill: '#3D5AFE',
  accentSoft: '#1E2342',
  moneyIn: '#5BD08D',
  overBudget: '#FF8A80',
  warning: '#F5C26B',
  warningSoft: '#33280F',
  errorSoft: '#3A1A1C',
  successSoft: '#123020',
  onAccent: '#FFFFFF',
  tileTrack: '#2A2A2F',
  // Shadows don't read on black; a lighter surface does the lifting.
  cardShadow: '0 0 0 rgba(0, 0, 0, 0)',
};

export type Scheme = 'light' | 'dark';
export const palettes: Record<Scheme, Colors> = { light, dark };

/**
 * Ten preset pocket colours. `bg` is the tile, `fg` is text on it; every pair passes WCAG AA
 * for body text in both modes (checked in src/theme/__tests__/tokens.test.ts).
 */
const pocketsLight = {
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
};
export type PocketColor = keyof typeof pocketsLight;
export type Pair = { bg: string; fg: string };

const pocketsDark: Record<PocketColor, Pair> = {
  green: { bg: '#143524', fg: '#A6E3BE' },
  amber: { bg: '#3A2E0C', fg: '#FFDE8A' },
  blue: { bg: '#12294D', fg: '#AECBFF' },
  rose: { bg: '#451826', fg: '#FFB3C4' },
  teal: { bg: '#0E3633', fg: '#9BE3DC' },
  slate: { bg: '#2A2E39', fg: '#CDD2DF' },
  purple: { bg: '#2E2050', fg: '#D3BEFF' },
  orange: { bg: '#43260F', fg: '#FFC49B' },
  pink: { bg: '#42183A', fg: '#FDB5E4' },
  indigo: { bg: '#232A55', fg: '#BCC5FF' },
};
export const pocketPalettes: Record<Scheme, Record<PocketColor, Pair>> = {
  light: pocketsLight,
  dark: pocketsDark,
};
export const pocketColorNames = Object.keys(pocketsLight) as PocketColor[];

export function isPocketColor(name: string | null | undefined): name is PocketColor {
  return !!name && name in pocketsLight;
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
