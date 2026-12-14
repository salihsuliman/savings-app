import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { useSpendingTotal } from '@/features/home/queries';
import { formatMoney, moneyLabel, toPence } from '@/lib/format';
import { type Month, monthBounds, monthLabel, monthOf, shiftMonth } from '@/lib/month';
import { makeStyles, useTheme } from '@/theme/theme';
import { font, fontSize, layout, maxFontScale, minTap, radius, space } from '@/theme/tokens';

import { type Shown, showMonth } from './month';

/** The bar stays above the list, so past this size it would leave no room for it. */
const MAX_SCALE = maxFontScale.display;

type Props = {
  /** Which list this is for. */
  scope: string;
  month: Shown;
  /** The earliest month there's anything in. */
  first: Month;
  /** While searching, which looks through every month. */
  searching?: boolean;
  /** Show what was spent across every pocket that counts. */
  withTotal?: boolean;
  /** Off where the screen already has a margin. */
  margin?: boolean;
};

/** "‹ December 2026 ›". Tapping the name opens a list of months. */
export function MonthBar({ scope, month, first, searching, withTotal, margin = true }: Props) {
  const styles = useStyles();
  if (searching)
    return (
      <View style={margin && styles.margin}>
        <Text style={styles.total} testID="month-searching">
          Searching every month
        </Text>
      </View>
    );

  const now = monthOf(new Date());
  const isAll = month === 'all';
  return (
    <View style={[styles.bar, margin && styles.margin]}>
      <Arrow
        label="Previous month"
        name={{ ios: 'chevron.left', android: 'chevron_left' }}
        disabled={isAll || month <= first}
        onPress={() => showMonth(scope, shiftMonth(month, -1))}
        testID="month-previous"
      />
      <Pressable
        onPress={() => router.push({ pathname: '/pick-month', params: { scope, first } })}
        accessibilityRole="button"
        accessibilityLabel={isAll ? 'All time' : monthLabel(month)}
        accessibilityHint="Choose another month"
        testID="month-pick"
        style={styles.middle}>
        <View style={styles.name}>
          <Text style={styles.label} maxFontSizeMultiplier={MAX_SCALE} testID="month-label">
            {isAll ? 'All time' : monthLabel(month)}
          </Text>
          <Down />
        </View>
        {!isAll && withTotal && <Total month={month} />}
      </Pressable>
      <Arrow
        label="Next month"
        name={{ ios: 'chevron.right', android: 'chevron_right' }}
        disabled={isAll || month >= now}
        onPress={() => showMonth(scope, shiftMonth(month, 1))}
        testID="month-next"
      />
    </View>
  );
}

/** At the end of a month: on to the one before. */
export function EarlierButton({ scope, earlier }: { scope: string; earlier: Month }) {
  return (
    <Button
      label={`See ${monthLabel(earlier)}`}
      variant="secondary"
      onPress={() => showMonth(scope, earlier)}
      testID="month-see-earlier"
    />
  );
}

function Total({ month }: { month: Month }) {
  const styles = useStyles();
  const { from, to } = monthBounds(month);
  const total = useSpendingTotal({ period_start: from, period_end: to });
  if (total.data === undefined) return null;
  const pence = toPence(total.data);
  return (
    <Text
      style={styles.total}
      maxFontSizeMultiplier={MAX_SCALE}
      accessibilityLabel={`${moneyLabel(pence)} spent`}
      testID="month-total">
      {formatMoney(pence)} spent
    </Text>
  );
}

function Down() {
  const { colors } = useTheme();
  return (
    <Icon
      name={{ ios: 'chevron.down', android: 'keyboard_arrow_down' }}
      tintColor={colors.textMuted}
      size={14}
    />
  );
}

function Arrow({
  label,
  name,
  disabled,
  onPress,
  testID,
}: {
  label: string;
  name: IconName;
  disabled: boolean;
  onPress: () => void;
  testID: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      testID={testID}
      style={[styles.arrow, disabled && styles.off]}>
      <Icon name={name} tintColor={colors.text} size={18} />
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    boxShadow: colors.cardShadow,
  },
  middle: {
    flex: 1,
    minHeight: minTap + 8,
    paddingVertical: space.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  label: {
    fontFamily: font.medium,
    flexShrink: 1,
    fontSize: fontSize.body,
    color: colors.text,
    textAlign: 'center',
  },
  total: {
    fontFamily: font.regular,
    fontSize: fontSize.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
  arrow: {
    minWidth: minTap + 4,
    minHeight: minTap + 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  off: { opacity: 0.25 },
  margin: { marginHorizontal: layout.gutter, marginTop: space.md },
}));
