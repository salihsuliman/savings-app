import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { moneyLabel, moneyParts, type SignMode } from '@/lib/format';
import { useTheme } from '@/theme/theme';
import { font, fontSize, maxFontScale } from '@/theme/tokens';

type Size = 'display' | 'heading' | 'title' | 'body' | 'caption';
type Tone = 'auto' | 'default' | 'muted' | 'onColor';

type Props = {
  pence: number;
  currency?: string;
  size?: Size;
  /** 'never' shows spending without a minus, as banking apps do. */
  signMode?: SignMode;
  /** 'auto' shows money in green when it carries a plus sign. */
  tone?: Tone;
  /** A font from `font`; numbers default to Inter Tight. */
  weight?: string;
  testID?: string;
  style?: StyleProp<TextStyle>;
  /** Extra words for screen readers, e.g. "spent" or "received". */
  accessibilitySuffix?: string;
};

/** U+2060 WORD JOINER: stops a line break inside the number at any text size. */
const J = '⁠';

/**
 * An amount that never wraps mid-number. At display size the pence are set smaller,
 * as in "£2,410.60".
 */
export function Money({
  pence,
  currency = 'GBP',
  size = 'body',
  signMode = 'negative-only',
  tone = 'auto',
  weight,
  testID,
  style,
  accessibilitySuffix,
}: Props) {
  const { colors } = useTheme();

  const p = moneyParts(pence, currency, signMode);
  const sign = p.sign === '-' ? '−' : p.sign;
  const color =
    tone === 'onColor'
      ? colors.onAccent
      : tone === 'muted'
        ? colors.textMuted
        : tone === 'auto' && p.sign === '+'
          ? colors.moneyIn
          : colors.text;
  const base = fontSize[size];
  const smallPence = size === 'display' || size === 'heading';
  const label = moneyLabel(signMode === 'never' ? Math.abs(pence) : pence, currency);
  const prefix = p.sign === '+' ? 'plus ' : '';
  const whole = [sign, ...p.symbol.trim(), p.symbol.endsWith(' ') ? ' ' : '', ...p.whole]
    .filter(Boolean)
    .join(J);

  return (
    <Text
      testID={testID}
      accessibilityLabel={`${prefix}${label}${accessibilitySuffix ? ` ${accessibilitySuffix}` : ''}`}
      // Big numbers stop growing sooner, as iOS large titles do; row amounts scale fully.
      maxFontSizeMultiplier={
        size === 'display'
          ? maxFontScale.display
          : size === 'heading' || size === 'title'
            ? maxFontScale.heading
            : undefined
      }
      style={[
        styles.base,
        {
          fontSize: base,
          lineHeight: Math.round(base * 1.2),
          color,
          fontFamily:
            weight ?? (size === 'body' || size === 'caption' ? font.displayMedium : font.display),
          letterSpacing: size === 'display' ? -1.2 : size === 'heading' ? -0.6 : 0,
        },
        style,
      ]}>
      {whole}
      {J}
      <Text style={smallPence ? { fontSize: Math.round(base * 0.55) } : undefined}>
        .{J}
        {p.fraction}
      </Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  base: { flexShrink: 0, fontVariant: ['tabular-nums'] },
});
