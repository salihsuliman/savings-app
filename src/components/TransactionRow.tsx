import { Pressable, Text, useWindowDimensions, View } from 'react-native';

import { displayName, type FeedRow, kindLabel } from '@/features/transactions/model';
import { moneyLabel, toPence } from '@/lib/format';
import { makeStyles, useTheme } from '@/theme/theme';
import { font, fontSize, layout, minTap, radius, space, stackedRowFontScale } from '@/theme/tokens';

import { MerchantLogo } from './MerchantLogo';
import { Money } from './Money';

type Props = {
  tx: FeedRow;
  onPress: (id: string) => void;
  /** Show which account it came from (the all-accounts feed). */
  showAccount?: boolean;
  /** Inside a card: a little less padding at the sides. */
  compact?: boolean;
};

/**
 * One transaction: merchant logo, name, pocket chip or type, and the amount. Money in is
 * green with a plus. At very large text sizes the amount moves under the name so it is
 * never squeezed or cut off.
 */
export function TransactionRow({ tx, onPress, showAccount, compact }: Props) {
  const { pocketColor } = useTheme();
  const styles = useStyles();

  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= stackedRowFontScale;
  const name = displayName(tx);
  const pence = toPence(tx.amount);
  const moneyIn = pence > 0;
  const pocket = tx.pocket;
  const what = pocket ? `${pocket.name} pocket` : kindLabel[tx.kind];
  const a11y = [
    name,
    `${moneyIn ? 'received' : tx.kind === 'spend' ? 'spent' : 'sent'} ${moneyLabel(Math.abs(pence), tx.currency)}`,
    what,
    tx.is_pending ? 'pending' : null,
    showAccount && tx.account ? `from ${tx.account.name}` : null,
  ]
    .filter(Boolean)
    .join(', ');

  const amount = (
    <Money
      pence={pence}
      currency={tx.currency}
      signMode={moneyIn ? 'always' : 'never'}
      testID={`tx-amount-${tx.id}`}
    />
  );

  return (
    <Pressable
      testID={`tx-row-${tx.id}`}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityHint="Opens the transaction details"
      onPress={() => onPress(tx.id)}
      style={({ pressed }) => [
        styles.row,
        compact && styles.compact,
        stacked && styles.rowTop,
        pressed && styles.pressed,
      ]}>
      <MerchantLogo name={name} />
      <View style={styles.middle}>
        <View style={stacked ? styles.stack : styles.line}>
          <Text style={styles.name} numberOfLines={stacked ? undefined : 2}>
            {name}
          </Text>
          {!stacked && amount}
        </View>
        <View style={styles.meta}>
          {tx.is_pending && <Text style={styles.pending}>Pending</Text>}
          {pocket ? (
            <View style={styles.pocket}>
              <View style={[styles.dot, { backgroundColor: pocketColor(pocket.color).fg }]} />
              <Text style={styles.caption}>{pocket.name}</Text>
            </View>
          ) : (
            <Text style={styles.caption}>{kindLabel[tx.kind]}</Text>
          )}
          {showAccount && tx.account && (
            <Text style={styles.caption} numberOfLines={stacked ? undefined : 1}>
              · {tx.account.name}
            </Text>
          )}
        </View>
        {stacked && amount}
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: layout.gutter,
    minHeight: minTap + 20,
  },
  compact: { paddingHorizontal: space.lg },
  rowTop: { alignItems: 'flex-start' },
  pressed: { backgroundColor: colors.surfaceMuted },
  middle: { flex: 1, gap: 3 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  stack: { gap: space.xs },
  name: { fontFamily: font.medium, flex: 1, fontSize: fontSize.body, color: colors.text },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, rowGap: 2 },
  pocket: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  caption: {
    fontFamily: font.regular,
    fontSize: fontSize.caption,
    color: colors.textMuted,
    flexShrink: 1,
  },
  pending: {
    fontFamily: font.medium,
    fontSize: fontSize.small + 1,
    color: colors.warning,
    backgroundColor: colors.warningSoft,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 1,
    overflow: 'hidden',
  },
}));
