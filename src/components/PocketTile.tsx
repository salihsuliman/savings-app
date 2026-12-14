import { StyleSheet, Text, View } from 'react-native';

import { moneyLabel } from '@/lib/format';
import { useTheme } from '@/theme/theme';
import { font, fontSize, maxFontScale, minTap, radius, space } from '@/theme/tokens';

import { Money } from './Money';
import { Tappable } from './Tappable';
import { ProgressBar } from './ui';

type Props = {
  id: string;
  name: string;
  emoji: string | null;
  color: string | null;
  /** Monthly budget in pence; null when the pocket has no budget. */
  budgetPence: number | null;
  spentPence: number;
  onPress?: (id: string) => void;
};

/**
 * A coloured pocket tile: emoji, name, and the amount left ("£309 left of £400"). Over budget
 * shows the word "over" as well as red, so colour is never the only signal.
 */
export function PocketTile({ id, name, emoji, color, budgetPence, spentPence, onPress }: Props) {
  const { colors, pocketColor } = useTheme();

  const c = pocketColor(color);
  const hasBudget = budgetPence !== null && budgetPence > 0;
  const remaining = hasBudget ? budgetPence - spentPence : 0;
  const over = hasBudget && remaining < 0;
  const a11y = hasBudget
    ? over
      ? `${name}, ${moneyLabel(-remaining)} over budget`
      : `${name}, ${moneyLabel(remaining)} left of ${moneyLabel(budgetPence)}`
    : `${name}, ${moneyLabel(spentPence)} spent`;

  return (
    <Tappable
      testID={`pocket-tile-${id}`}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={a11y}
      disabled={!onPress}
      onPress={() => onPress?.(id)}
      style={[styles.tile, { backgroundColor: colors.surface, boxShadow: colors.cardShadow }]}>
      <View style={[styles.badge, { backgroundColor: c.bg }]}>
        <Text style={styles.emoji} accessible={false} allowFontScaling={false}>
          {emoji ?? '•'}
        </Text>
      </View>
      <Text
        style={[styles.name, { color: colors.textMuted }]}
        numberOfLines={2}
        maxFontSizeMultiplier={maxFontScale.heading}>
        {name}
      </Text>
      <View style={styles.amountLine}>
        <Money
          pence={hasBudget ? Math.abs(remaining) : spentPence}
          size="title"
          signMode="never"
          style={{ color: over ? colors.overBudget : colors.text }}
        />
        <Text
          style={[styles.suffix, { color: over ? colors.overBudget : colors.textMuted }]}
          maxFontSizeMultiplier={maxFontScale.heading}>
          {hasBudget ? (over ? 'over' : 'left') : 'spent'}
        </Text>
      </View>
      {hasBudget && (
        <ProgressBar
          value={spentPence / budgetPence}
          over={over}
          label={`${name} budget used`}
          color={c.fg}
          trackColor={colors.tileTrack}
        />
      )}
    </Tappable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flexGrow: 1,
    flexBasis: 150,
    minHeight: minTap * 3,
    borderRadius: radius.tile,
    padding: space.lg,
    gap: space.xs,
  },
  badge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  emoji: { fontSize: 18 },
  name: { fontFamily: font.medium, fontSize: fontSize.caption + 1 },
  amountLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: space.xs,
    marginBottom: space.xs,
  },
  suffix: { fontFamily: font.medium, fontSize: fontSize.caption },
});
