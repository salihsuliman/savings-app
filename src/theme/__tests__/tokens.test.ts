import { bankColors, bankForeground, fallbackBankColor } from '@/features/accounts/banks';

import { palettes, pocketPalettes, type Scheme } from '../tokens';

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const schemes: Scheme[] = ['light', 'dark'];

describe('colour contrast (WCAG AA, 4.5:1 for body text)', () => {
  it.each(Object.entries({ ...bankColors, fallback: fallbackBankColor }))(
    'its own text colour on bank colour %s',
    (key, bg) => {
      expect(contrast(bg, bankForeground(key === 'fallback' ? null : key))).toBeGreaterThanOrEqual(4.5);
    },
  );

  describe.each(schemes)('%s mode', (scheme) => {
    const colors = palettes[scheme];
    it.each(Object.entries(pocketPalettes[scheme]))('pocket colour %s', (_, { bg, fg }) => {
      expect(contrast(bg, fg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.overBudget, bg)).toBeGreaterThanOrEqual(4.5);
    });
    it.each([
      ['text', colors.text, colors.background],
      ['text on surface', colors.text, colors.surface],
      ['text on accent background', colors.text, colors.accentSoft],
      ['muted text', colors.textMuted, colors.background],
      ['muted text on surface', colors.textMuted, colors.surface],
      ['muted text on accent background', colors.textMuted, colors.accentSoft],
      ['money in', colors.moneyIn, colors.surface],
      ['money in on background', colors.moneyIn, colors.background],
      ['money in on success background', colors.moneyIn, colors.successSoft],
      ['over budget', colors.overBudget, colors.surface],
      ['over budget on background', colors.overBudget, colors.background],
      ['error on error background', colors.overBudget, colors.errorSoft],
      ['accent', colors.accent, colors.surface],
      ['accent on background', colors.accent, colors.background],
      ['accent on accent background', colors.accent, colors.accentSoft],
      ['white on accent fill', colors.onAccent, colors.accentFill],
      ['warning', colors.warning, colors.warningSoft],
    ])('%s', (_, fg, bg) => {
      expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
    });
  });
});
