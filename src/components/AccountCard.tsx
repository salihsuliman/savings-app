import { Text, View } from 'react-native';

import { bankColor, bankForeground, bankName } from '@/features/accounts/banks';
import type { AccountOverview } from '@/features/accounts/queries';
import { moneyLabel, relativeTime, toPence } from '@/lib/format';
import { makeStyles, useTheme } from '@/theme/theme';
import { font, fontSize, radius, space } from '@/theme/tokens';

import { BankLogo } from './BankLogo';
import { Money } from './Money';
import { Tappable } from './Tappable';

type Props = { account: AccountOverview; onPress: (id: string) => void };

/**
 * A card in the colour of the bank's own logo, so the logo melts into it. Current and savings
 * accounts show their balance; credit cards show what was spent this period instead.
 */
export function AccountCard({ account, onPress }: Props) {
  const { colors } = useTheme();
  const styles = useStyles();

  const card = account.kind === 'credit_card';
  const pence = card ? toPence(account.spent_this_period) : toPence(account.balance);
  const updated = relativeTime(account.balance_fetched_at);
  const noBalance = !card && account.balance === null;
  const bg = bankColor(account.institution);
  const fg = bankForeground(account.institution);
  const white = bg.toUpperCase() === '#FFFFFF';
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
    <Tappable
      testID={`account-card-${account.id}`}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityHint="Shows this account's transactions"
      onPress={() => onPress(account.id)}
      style={[
        styles.card,
        { backgroundColor: bg },
        white && { borderWidth: 1, borderColor: colors.border },
      ]}>
      <BankLogo institution={account.institution} size={40} bare />
      <View style={styles.bottom}>
        <Text style={[styles.name, { color: fg }]} numberOfLines={1}>
          {account.name}
        </Text>
        {account.hide_amount ? (
          <Text style={[styles.caption, { color: fg }]}>Amount hidden</Text>
        ) : noBalance ? (
          <Text style={[styles.caption, { color: fg }]}>Balance not available yet</Text>
        ) : (
          <Money
            pence={pence}
            currency={account.currency}
            size="title"
            style={{ color: fg }}
            signMode={card ? 'never' : 'negative-only'}
          />
        )}
        <Text style={[styles.caption, { color: fg }]} numberOfLines={1}>
          {[card ? 'Spent this month' : null, updated ? `Updated ${updated}` : null]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>
    </Tappable>
  );
}

const useStyles = makeStyles((colors) => ({
  card: {
    width: 208,
    minHeight: 148,
    borderRadius: radius.card,
    padding: space.lg,
    gap: space.md,
    justifyContent: 'space-between',
    boxShadow: colors.cardShadow,
  },
  bottom: { gap: 2 },
  name: { fontFamily: font.medium, fontSize: fontSize.caption + 1 },
  caption: { fontFamily: font.regular, fontSize: fontSize.small + 1 },
}));
