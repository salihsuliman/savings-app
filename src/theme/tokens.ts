/** Design tokens. Phase 3 fills these out; Phase 6 adds the dark palette. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { row: 12, card: 20, tile: 24 } as const;

export const fontSize = { caption: 13, body: 16, title: 20, heading: 28, display: 40 } as const;

export const colors = {
  background: '#F7F7FA',
  surface: '#FFFFFF',
  text: '#111114',
  textMuted: '#5E6068',
  border: '#E4E4EA',
  accent: '#3D5AFE',
  moneyIn: '#138A4B',
  overBudget: '#C62828',
} as const;

/** Minimum tap target size in points. */
export const minTap = 44;

/**
 * Cap on system text scaling for large type. Body text scales without limit;
 * headings stop at this multiplier so single words never break mid-word on small screens.
 */
export const maxFontScale = { heading: 1.8, display: 1.6 } as const;
