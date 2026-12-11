import { RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BankLogo } from '@/components/BankLogo';
import { Button } from '@/components/Button';
import { Money } from '@/components/Money';
import { ScreenTitle, SettingsButton, SyncNotice } from '@/components/Screen';
import { Card, EmptyState, ErrorState, ListSkeleton, StatusPill } from '@/components/ui';
import {
  bankName,
  connectionStatus,
  RENEWAL_WARNING_DAYS,
  renewalDaysLeft,
} from '@/features/accounts/banks';
import { openEndute } from '@/features/accounts/endute';
import { ReminderSwitch } from '@/features/accounts/ReminderSwitch';
import {
  type Connection,
  type ConnectionAccount,
  useConnections,
  useSetAccountHidden,
} from '@/features/accounts/queries';
import { useConfigStatus, useLastSync, useRefresh } from '@/features/sync/useSync';
import { relativeTime, shortDate, toPence } from '@/lib/format';
import { makeStyles, useTheme } from '@/theme/theme';
import { fontSize, minTap, radius, space } from '@/theme/tokens';

const kindName: Record<ConnectionAccount['kind'], string> = {
  current: 'Current account',
  savings: 'Savings',
  credit_card: 'Credit card',
  other: 'Loan or investment',
};

export default function AccountsScreen() {
  const { colors } = useTheme();
  const styles = useStyles();

  const connections = useConnections();
  const lastSync = useLastSync();
  const config = useConfigStatus();
  const refresh = useRefresh();

  const openPortal = () => openEndute(refresh.onRefresh);

  const notSetUp = config.data && !config.data.bankSync;
  // Asking Endute isn't the same as a bank having anything new to say, so show both.
  const sent = relativeTime(
    connections.data
      ?.flatMap((c) => c.accounts.map((a) => a.last_synced_at))
      .filter((x): x is string => !!x)
      .sort()
      .at(-1),
  );
  const synced = relativeTime(lastSync.data?.finished_at ?? lastSync.data?.started_at);

  return (
    <SafeAreaView style={styles.safe} edges={['top']} testID="accounts-screen">
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refresh.refreshing}
            onRefresh={refresh.onRefresh}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }>
        <ScreenTitle title="Accounts" right={<SettingsButton />} />
        <SyncNotice message={refresh.message} onDismiss={refresh.dismiss} />

        <View style={styles.pad}>
          <Card style={styles.syncCard} testID="accounts-sync-card">
            {notSetUp ? (
              <Text style={styles.body} testID="accounts-not-set-up">
                Bank sync isn&apos;t set up yet. Add the Endute API key to Supabase, then pull down
                to sync.
              </Text>
            ) : (
              <Text style={styles.body} testID="accounts-last-sync">
                {lastSync.data
                  ? lastSync.data.status === 'succeeded'
                    ? `Checked ${synced}.${sent ? ` Your banks last sent something new ${sent}.` : ''}`
                    : `The last sync ${synced} didn’t finish. Pull down to try again.`
                  : 'Not synced yet. Pull down to sync.'}
              </Text>
            )}
            <View style={styles.buttons}>
              <Button
                label="Sync now"
                onPress={refresh.onRefresh}
                loading={refresh.refreshing}
                testID="accounts-sync-now"
              />
              <Button
                label="Manage banks in Endute"
                onPress={openPortal}
                variant="secondary"
                testID="accounts-open-endute"
              />
            </View>
            <ReminderSwitch testID="accounts-reminders" />
          </Card>
        </View>

        {connections.isPending ? (
          <ListSkeleton rows={4} testID="accounts-loading" />
        ) : connections.isError ? (
          <View style={styles.pad}>
            <ErrorState
              message="Couldn't load your banks."
              onRetry={() => connections.refetch()}
              testID="accounts-error"
            />
          </View>
        ) : connections.data.length === 0 ? (
          <View style={styles.pad}>
            <EmptyState
              testID="accounts-empty"
              title="No banks connected"
              body="Link your banks in the Endute portal. You approve access in each bank's own app, and they show up here after the next sync."
              action={{
                label: 'Open Endute',
                onPress: openPortal,
                testID: 'accounts-empty-open-endute',
              }}
            />
          </View>
        ) : (
          connections.data.map((c) => <ConnectionCard key={c.id} connection={c} />)
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function ConnectionCard({ connection }: { connection: Connection }) {
  const styles = useStyles();

  const status = connectionStatus(connection.status);
  const renewIn = renewalDaysLeft(connection.consent_renewal_due);
  const renewSoon = renewIn !== null && renewIn <= RENEWAL_WARNING_DAYS;

  return (
    <View style={styles.pad}>
      <Card style={styles.connection} testID={`connection-${connection.id}`}>
        <View style={styles.connectionHead}>
          <BankLogo institution={connection.institution} size={40} />
          <View style={styles.connectionTitle}>
            <Text style={styles.bank} accessibilityRole="header">
              {bankName(connection.institution)}
            </Text>
            <StatusPill
              label={status.label}
              tone={status.tone}
              testID={`connection-status-${connection.id}`}
            />
          </View>
        </View>
        {status.help && <Text style={styles.help}>{status.help}</Text>}
        {renewSoon && connection.consent_renewal_due && (
          <Text style={styles.renew} testID={`connection-renew-${connection.id}`}>
            {renewIn! <= 0
              ? 'Access needs renewing now. Reconfirm it in the Endute portal or your banking app.'
              : `Renew access by ${shortDate(connection.consent_renewal_due)}. Endute will email you a link.`}
          </Text>
        )}
        {connection.accounts.map((a) => (
          <AccountRow key={a.id} account={a} />
        ))}
      </Card>
    </View>
  );
}

function AccountRow({ account }: { account: ConnectionAccount }) {
  const { colors } = useTheme();
  const styles = useStyles();

  const setHidden = useSetAccountHidden();
  const card = account.kind === 'credit_card';
  const pence = toPence(account.balance);
  const updated = relativeTime(account.balance_fetched_at);
  const detail = [
    kindName[account.kind],
    account.masked_identifier ? `•••• ${account.masked_identifier.slice(-4)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View
      style={[styles.account, account.is_hidden && styles.hidden]}
      testID={`account-row-${account.id}`}>
      <View style={styles.accountMain}>
        <View style={styles.accountText}>
          <Text style={styles.accountName}>{account.name}</Text>
          <Text style={styles.caption}>{detail}</Text>
          {updated && <Text style={styles.caption}>Updated {updated}</Text>}
        </View>
        {account.balance === null ? (
          <Text style={styles.caption}>No balance yet</Text>
        ) : (
          <View style={styles.balance}>
            <Money
              pence={card ? Math.abs(pence) : pence}
              currency={account.currency}
              signMode={card ? 'never' : 'negative-only'}
              accessibilitySuffix={card && pence < 0 ? 'owed' : undefined}
            />
            {card && pence < 0 && <Text style={styles.caption}>owed</Text>}
          </View>
        )}
      </View>
      <View style={styles.toggleRow}>
        <Text style={styles.toggleLabel}>Show on Home</Text>
        <Switch
          testID={`account-visible-${account.id}`}
          value={!account.is_hidden}
          onValueChange={(visible) => setHidden.mutate({ id: account.id, hidden: !visible })}
          accessibilityLabel={`Show ${account.name} on Home`}
          trackColor={{ true: colors.accentFill }}
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: space.xxl, gap: space.md },
  pad: { paddingHorizontal: space.lg },
  syncCard: { gap: space.md },
  body: { fontSize: fontSize.body, color: colors.textMuted, lineHeight: 22 },
  buttons: { gap: space.sm },
  connection: { gap: space.md },
  connectionHead: { flexDirection: 'row', alignItems: 'center', gap: space.md, flexWrap: 'wrap' },
  connectionTitle: { flex: 1, minWidth: 140, gap: space.xs },
  bank: { fontSize: fontSize.title, fontWeight: '700', color: colors.text },
  help: { fontSize: fontSize.body, color: colors.textMuted, lineHeight: 22 },
  renew: {
    fontSize: fontSize.body,
    color: colors.warning,
    backgroundColor: colors.warningSoft,
    padding: space.md,
    borderRadius: radius.row,
    overflow: 'hidden',
  },
  account: {
    gap: space.sm,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  hidden: { opacity: 0.6 },
  accountMain: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  accountText: { flex: 1, minWidth: 160, gap: 2 },
  accountName: { fontSize: fontSize.body, fontWeight: '600', color: colors.text },
  caption: { fontSize: fontSize.caption, color: colors.textMuted },
  balance: { alignItems: 'flex-end' },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: minTap,
    gap: space.sm,
  },
  toggleLabel: { fontSize: fontSize.body, color: colors.text, flexShrink: 1 },
}));
