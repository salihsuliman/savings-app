import { Text, View } from 'react-native';

import { dayLabel, formatMoney, moneyLabel } from '@/lib/format';
import { makeStyles } from '@/theme/theme';
import { fontSize, space } from '@/theme/tokens';

type Props = { day: string; spentPence: number; inPence: number; currency?: string };

/** "Yesterday ......... £12.40 spent". Shows money in only on days with no spending. */
export function DayHeader({ day, spentPence, inPence, currency = 'GBP' }: Props) {
  const styles = useStyles();

  const label = dayLabel(day);
  const total =
    spentPence > 0
      ? {
          text: `${formatMoney(spentPence, currency)} spent`,
          a11y: `${moneyLabel(spentPence, currency)} spent`,
        }
      : inPence > 0
        ? {
            text: `${formatMoney(inPence, currency, 'always')} in`,
            a11y: `${moneyLabel(inPence, currency)} received`,
          }
        : null;
  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="header"
      accessibilityLabel={total ? `${label}, ${total.a11y}` : label}
      testID={`day-${day}`}>
      <Text style={styles.label}>{label}</Text>
      {total && <Text style={styles.total}>{total.text.replace(/ /g, ' ')}</Text>}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.xl,
    paddingBottom: space.sm,
    backgroundColor: colors.background,
  },
  label: {
    fontSize: fontSize.caption,
    fontWeight: '700',
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  total: { fontSize: fontSize.caption, color: colors.textMuted, fontVariant: ['tabular-nums'] },
}));
