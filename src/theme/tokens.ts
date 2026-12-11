/** Design tokens. Components read colours through useTheme/makeStyles (./theme), never from here. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { row: 12, card: 20, tile: 24, pill: 999 } as const;

/** One family (system font), four sizes plus a display size for balances. */
export const fontSize = { caption: 13, body: 16, title: 20, heading: 28, display: 40 } as const;

const light = {
  background: '#F7F7FA',
  surface: '#FFFFFF',
  surfaceMuted: '#EFEFF4',
  text: '#111114',
  textMuted: '#5E6068',
  border: '#E4E4EA',
  /** Accent for text, icons and thin lines. */
  accent: '#3D5AFE',
  /** Accent behind white text: buttons, selected chips. */
  accentFill: '#3D5AFE',
  accentSoft: '#F0F2FF',
  moneyIn: '#107A42',
  overBudget: '#BF2626',
  warning: '#9A5B00',
  warningSoft: '#FFF3DC',
  errorSoft: '#FDECEC',
  successSoft: '#E6F4EC',
  onAccent: '#FFFFFF',
  /** The empty part of a progress bar on a coloured tile. */
  tileTrack: 'rgba(255,255,255,0.6)',
};
export type Colors = typeof light;

const dark: Colors = {
  background: '#0E0F13',
  surface: '#1A1C22',
  surfaceMuted: '#262932',
  text: '#F4F5F7',
  textMuted: '#A4A8B3',
  border: '#2E323C',
  accent: '#A3B1FF',
  accentFill: '#3D5AFE',
  accentSoft: '#222A4D',
  moneyIn: '#5BD08D',
  overBudget: '#FF8A80',
  warning: '#F5C26B',
  warningSoft: '#3A2C0E',
  errorSoft: '#3D1A1C',
  successSoft: '#12321F',
  onAccent: '#FFFFFF',
  tileTrack: 'rgba(255,255,255,0.18)',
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
