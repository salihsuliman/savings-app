import { Pressable, Text, View } from 'react-native';

import { bankColor, bankName } from '@/features/accounts/banks';
import type { AccountOverview } from '@/features/accounts/queries';
import { moneyLabel, relativeTime, toPence } from '@/lib/format';
import { makeStyles } from '@/theme/theme';
import { fontSize, radius, space } from '@/theme/tokens';

import { BankLogo } from './BankLogo';
import { Money } from './Money';

type Props = { account: AccountOverview; onPress: (id: string) => void };

/**
 * A card in the bank's colour. Current and savings accounts show their balance; credit
 * cards show what was spent this period instead.
 */
export function AccountCard({ account, onPress }: Props) {
  const styles = useStyles();

  const card = account.kind === 'credit_card';
  const pence = card ? toPence(account.spent_this_period) : toPence(account.balance);
  const updated = relativeTime(account.balance_fetched_at);
  const noBalance = !card && account.balance === null;
  const a11y = [
    `${bankName(account.institution)} ${account.name}`,
    account.hide_amount
      ? 'amount hidden'
      : noBalance
        ? 'balance not available yet'
        : card
          ? `${moneyLabel(pence, account.currency)} spent this period`
          : `balance ${moneyLabel(pence, account.currency)}`,
    updated ? `updated ${updated}` : null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Pressable
      testID={`account-card-${account.id}`}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityHint="Shows this account's transactions"
      onPress={() => onPress(account.id)}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: bankColor(account.institution) },
        pressed && styles.pressed,
      ]}>
      <BankLogo institution={account.institution} size={40} />
      <Text style={styles.name}>{account.name}</Text>
      <View style={styles.amount}>
        {card && <Text style={styles.caption}>Spent this period</Text>}
        {account.hide_amount ? (
          <Text style={styles.caption}>Amount hidden</Text>
        ) : noBalance ? (
          <Text style={styles.caption}>Balance not available yet</Text>
        ) : (
          <Money
            pence={pence}
            currency={account.currency}
            size="title"
            tone="onColor"
            signMode={card ? 'never' : 'negative-only'}
          />
        )}
      </View>
      {updated && <Text style={styles.caption}>Updated {updated}</Text>}
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  card: {
    width: 220,
    minHeight: 160,
    borderRadius: radius.card,
    padding: space.lg,
    gap: space.sm,
  },
  pressed: { opacity: 0.85 },
  name: { fontSize: fontSize.body, fontWeight: '600', color: colors.onAccent },
  amount: { gap: 2, marginTop: 'auto' },
  caption: { fontSize: fontSize.caption, color: colors.onAccent, opacity: 0.92 },
}));
