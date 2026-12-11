import { Pressable, StyleSheet, Text, View } from 'react-native';

import { moneyLabel } from '@/lib/format';
import { useTheme } from '@/theme/theme';
import { fontSize, minTap, radius, space } from '@/theme/tokens';

import { Money } from './Money';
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
    <Pressable
      testID={`pocket-tile-${id}`}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={a11y}
      disabled={!onPress}
      onPress={() => onPress?.(id)}
      style={({ pressed }) => [styles.tile, { backgroundColor: c.bg }, pressed && styles.pressed]}>
      <Text style={styles.emoji} accessible={false}>
        {emoji ?? '•'}
      </Text>
      <Text style={[styles.name, { color: c.fg }]}>{name}</Text>
      <View style={styles.amountLine}>
        <Money
          pence={hasBudget ? Math.abs(remaining) : spentPence}
          size="title"
          signMode="never"
          style={{ color: over ? colors.overBudget : c.fg }}
        />
        <Text style={[styles.suffix, { color: over ? colors.overBudget : c.fg }]}>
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
    </Pressable>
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
  pressed: { opacity: 0.85 },
  emoji: { fontSize: 28 },
  name: { fontSize: fontSize.body, fontWeight: '600' },
  amountLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: space.xs },
  suffix: { fontSize: fontSize.caption, fontWeight: '600' },
});
