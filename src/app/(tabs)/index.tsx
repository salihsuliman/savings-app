import { router } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccountCard } from '@/components/AccountCard';
import { Button } from '@/components/Button';
import { Money } from '@/components/Money';
import { PocketGrid } from '@/components/PocketGrid';
import { SavingsCard } from '@/components/SavingsCard';
import { CustomiseButton, ScreenTitle, SettingsButton, SyncNotice } from '@/components/Screen';
import { TransactionRow } from '@/components/TransactionRow';
import { EmptyState, ErrorState, ListSkeleton, ProgressBar, Skeleton } from '@/components/ui';
import { RenewalBanner } from '@/features/accounts/RenewalBanner';
import { useAccountOverview } from '@/features/accounts/queries';
import { homeNumbers, spentCaption } from '@/features/home/model';
import { useCurrentPeriod, usePocketSummary, useSpendingTotal } from '@/features/home/queries';
import { useShownSections } from '@/features/home/sections';
import { withSpend } from '@/features/pockets/model';
import { usePockets } from '@/features/pockets/queries';
import { withProgress } from '@/features/savings/model';
import { useBuckets, useSavingsSummary } from '@/features/savings/queries';
import { monthFilter, showMonth, useShownMonth } from '@/features/transactions/month';
import { EarlierButton, MonthBar } from '@/features/transactions/MonthBar';
import { useFirstMonth, useRecentTransactions } from '@/features/transactions/queries';
import { monthLabel, monthOf } from '@/lib/month';
import { useRefresh } from '@/features/sync/useSync';
import {
  daysLeftInPeriod,
  formatMoneyShort,
  moneyLabel,
  relativeTime,
  toPence,
} from '@/lib/format';
import { makeStyles, useTheme } from '@/theme/theme';
import { fontSize, minTap, radius, space } from '@/theme/tokens';

const SCOPE = 'home';

export default function HomeScreen() {
  const { colors } = useTheme();
  const styles = useStyles();

  const accounts = useAccountOverview();
  const period = useCurrentPeriod();
  const summary = usePocketSummary(period.data);
  const allPockets = usePockets();
  const pockets = allPockets.data?.filter((p) => !p.archived_at);
  const counted = new Set(pockets?.filter((p) => p.in_total).map((p) => p.id));
  const total = useSpendingTotal(period.data);
  const shown = useShownSections();
  const recentMonth = useShownMonth(SCOPE);
  const first = useFirstMonth() ?? monthOf(new Date());
  const { month, earlier } = monthFilter(recentMonth, first);
  const recent = useRecentTransactions(6, month);
  const refresh = useRefresh();

  const openTransaction = (id: string) =>
    router.push({ pathname: '/transaction/[id]', params: { id } });
  const openAccount = (id: string) =>
    router.push({ pathname: '/transactions', params: { account: id } });

  const buckets = useBuckets().data?.filter((b) => !b.archived_at);
  const savings = useSavingsSummary();
  const openBucket = (id: string) => router.push({ pathname: '/bucket/[id]', params: { id } });
  const openPocket = (id: string) => router.push({ pathname: '/pocket/[id]', params: { id } });
  const hasOwnPockets = pockets?.some((p) => !p.is_system) ?? false;

  const loading = accounts.isPending || period.isPending;
  const failed = accounts.isError || period.isError;

  return (
    <SafeAreaView style={styles.safe} edges={['top']} testID="home-screen">
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refresh.refreshing}
            onRefresh={refresh.onRefresh}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
        testID="home-scroll">
        <ScreenTitle
          title="Home"
          right={
            <View style={styles.buttons}>
              <CustomiseButton />
              <SettingsButton />
            </View>
          }
        />
        <SyncNotice message={refresh.message} onDismiss={refresh.dismiss} />
        <RenewalBanner />

        {loading ? (
          <HomeSkeleton />
        ) : failed ? (
          <View style={styles.pad}>
            <ErrorState
              message="Couldn't load your accounts."
              onRetry={() => {
                accounts.refetch();
                period.refetch();
              }}
              testID="home-error"
            />
          </View>
        ) : accounts.data.length === 0 ? (
          <View style={styles.pad}>
            <EmptyState
              testID="home-empty"
              title="No bank accounts yet"
              body="Link your banks in Endute, then pull down here to sync. Your balances and spending will show up straight away."
              action={{
                label: 'Go to Accounts',
                onPress: () => router.push('/accounts'),
                testID: 'home-go-accounts',
              }}
            />
          </View>
        ) : (
          <HomeContent
            accounts={accounts.data.filter((a) => !a.is_hidden)}
            spent={total.data}
            leftOut={(pockets ?? []).filter((p) => !p.in_total).map((p) => p.name)}
            shown={shown}
            periodEnd={period.data.period_end}
            periodStartDay={Number(period.data.period_start.slice(8, 10))}
            pockets={(summary.data ?? []).filter((s) => counted.has(s.pocket_id))}
            onAccount={openAccount}
          />
        )}

        {!loading &&
          !failed &&
          accounts.data.length > 0 &&
          shown('pockets') &&
          pockets &&
          summary.data && (
            <View style={styles.section} testID="home-pockets">
              <View style={styles.sectionHead}>
                <Text style={styles.sectionTitle} accessibilityRole="header">
                  Pockets
                </Text>
                <Pressable
                  onPress={() => router.push(hasOwnPockets ? '/pockets' : '/pocket-form')}
                  accessibilityRole="button"
                  accessibilityLabel={hasOwnPockets ? 'See all pockets' : 'New pocket'}
                  testID="home-pockets-link"
                  style={styles.link}>
                  <Text style={styles.linkText}>{hasOwnPockets ? 'See all' : 'New pocket'}</Text>
                </Pressable>
              </View>
              <PocketGrid pockets={withSpend(pockets, summary.data)} onPress={openPocket} />
            </View>
          )}

        {!loading &&
          !failed &&
          shown('savings') &&
          buckets &&
          buckets.length > 0 &&
          savings.data && (
            <View style={styles.section} testID="home-savings">
              <View style={styles.sectionHead}>
                <Text style={styles.sectionTitle} accessibilityRole="header">
                  Savings
                </Text>
              </View>
              <View style={[styles.pad, styles.savings]}>
                {withProgress(buckets, savings.data).map((b) => (
                  <SavingsCard key={b.id} bucket={b} onPress={openBucket} />
                ))}
              </View>
            </View>
          )}

        {!loading && !failed && accounts.data.length > 0 && shown('recent') && (
          <View style={styles.section}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle} accessibilityRole="header">
                Recent
              </Text>
              <Pressable
                onPress={() => {
                  // Carry the month over, so "all" is all of what's being looked at.
                  showMonth('transactions', recentMonth);
                  router.push('/transactions');
                }}
                accessibilityRole="button"
                accessibilityLabel="See all transactions"
                testID="home-see-all"
                style={styles.link}>
                <Text style={styles.linkText}>See all</Text>
              </Pressable>
            </View>
            <View style={styles.pad}>
              <MonthBar scope={SCOPE} month={recentMonth} first={first} margin={false} />
            </View>
            <View style={styles.listCard}>
              {recent.isPending ? (
                <ListSkeleton rows={4} />
              ) : recent.isError ? (
                <ErrorState
                  message="Couldn't load recent transactions."
                  onRetry={() => recent.refetch()}
                  testID="home-recent-error"
                />
              ) : recent.data.length === 0 ? (
                <View style={styles.none}>
                  <Text style={styles.muted}>
                    {month ? `Nothing in ${monthLabel(month)}.` : 'No transactions yet.'}
                  </Text>
                  {earlier && <EarlierButton scope={SCOPE} earlier={earlier} />}
                </View>
              ) : (
                recent.data.map((tx, i) => (
                  <View key={tx.id} style={i > 0 ? styles.divider : undefined}>
                    <TransactionRow tx={tx} onPress={openTransaction} />
                  </View>
                ))
              )}
            </View>
          </View>
        )}
        {!loading && !failed && accounts.data.length > 0 && (
          <View style={styles.pad}>
            <Button
              label="Customise Home"
              variant="secondary"
              onPress={() => router.push('/customise-home')}
              testID="home-customise"
            />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function HomeContent({
  accounts,
  pockets,
  spent,
  leftOut,
  shown,
  periodEnd,
  periodStartDay,
  onAccount,
}: {
  accounts: NonNullable<ReturnType<typeof useAccountOverview>['data']>;
  pockets: NonNullable<ReturnType<typeof usePocketSummary>['data']>;
  /** Undefined while loading. */
  spent: number | undefined;
  /** Pockets not counted in `spent`. */
  leftOut: string[];
  shown: ReturnType<typeof useShownSections>;
  periodEnd: string;
  periodStartDay: number;
  onAccount: (id: string) => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();

  const n = homeNumbers(accounts, pockets);
  const days = daysLeftInPeriod(periodEnd);
  const updated = relativeTime(n.updatedAt);
  const dayWord = days === 1 ? 'day' : 'days';
  const periodWord = periodStartDay === 1 ? 'this month' : 'this period';

  return (
    <>
      <View style={styles.headline} testID="home-headline">
        {shown('balance') && n.balanceAccounts > 0 && (
          <>
            <Text style={styles.muted}>Total balance</Text>
            <Money
              pence={n.balancePence}
              currency={n.currency}
              size="display"
              testID="home-balance"
            />
            <Text style={styles.muted}>
              {n.balanceAccounts} {n.balanceAccounts === 1 ? 'account' : 'accounts'}
              {updated ? ` · updated ${updated}` : ''}
            </Text>
          </>
        )}
        {n.budgetPence !== null && n.leftPence !== null ? (
          <View style={styles.budget} testID="home-budget">
            <Text
              style={[styles.budgetText, n.leftPence < 0 && { color: colors.overBudget }]}
              accessibilityLabel={
                n.leftPence < 0
                  ? `${moneyLabel(-n.leftPence)} over budget, ${days} ${dayWord} left`
                  : `${moneyLabel(n.leftPence)} left for ${days} ${dayWord}`
              }>
              {n.leftPence < 0
                ? `${formatMoneyShort(-n.leftPence)} over budget · ${days} ${dayWord} left`
                : `${formatMoneyShort(n.leftPence)} left for ${days} ${dayWord}`}
            </Text>
            <ProgressBar
              value={(n.budgetPence - n.leftPence) / n.budgetPence}
              over={n.leftPence < 0}
              label="Budget used this period"
            />
          </View>
        ) : (
          <Text style={styles.muted}>
            {days} {dayWord} left {periodWord}
          </Text>
        )}
      </View>

      {shown('cards') && accounts.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.cards}
          testID="home-account-cards"
          accessibilityLabel="Accounts">
          {accounts.map((a) => (
            <AccountCard key={a.id} account={a} onPress={onAccount} />
          ))}
        </ScrollView>
      )}

      {shown('spent') && (
        <View style={styles.pad}>
          <View style={styles.overview} testID="home-overview">
            <Text style={styles.overviewLabel}>You spent {periodWord}</Text>
            {spent === undefined ? (
              <Text style={styles.overviewLabel}>Adding it up…</Text>
            ) : (
              <Money
                pence={toPence(spent)}
                currency={n.currency}
                size="heading"
                tone="onColor"
                testID="home-spent"
              />
            )}
            <Text style={styles.overviewLabel}>{spentCaption(leftOut)}</Text>
          </View>
        </View>
      )}
    </>
  );
}

function HomeSkeleton() {
  const styles = useStyles();

  return (
    <View style={styles.pad} testID="home-loading" accessible accessibilityLabel="Loading">
      <Skeleton width="40%" height={14} />
      <Skeleton width="70%" height={44} style={{ marginTop: space.sm }} />
      <Skeleton width="50%" height={14} style={{ marginTop: space.sm }} />
      <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.xl }}>
        <Skeleton width={220} height={160} radius={radius.card} />
        <Skeleton width={120} height={160} radius={radius.card} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: space.xxl, gap: space.lg },
  pad: { paddingHorizontal: space.lg },
  buttons: { flexDirection: 'row' },
  headline: { paddingHorizontal: space.lg, gap: space.xs },
  muted: { fontSize: fontSize.body, color: colors.textMuted },
  budget: { gap: space.sm, marginTop: space.sm },
  budgetText: { fontSize: fontSize.body, color: colors.text, fontWeight: '600' },
  cards: { paddingHorizontal: space.lg, gap: space.md },
  overview: {
    borderRadius: radius.card,
    padding: space.xl,
    gap: space.xs,
    backgroundColor: colors.accentFill,
    experimental_backgroundImage: 'linear-gradient(135deg, #3D5AFE 0%, #4A2FD6 100%)',
  },
  overviewLabel: { fontSize: fontSize.body, color: colors.onAccent },
  section: { gap: space.sm },
  savings: { gap: space.md },
  sectionHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
  },
  sectionTitle: { fontSize: fontSize.title, fontWeight: '700', color: colors.text },
  link: { minHeight: minTap, justifyContent: 'center', paddingHorizontal: space.sm },
  linkText: { fontSize: fontSize.body, color: colors.accent, fontWeight: '600' },
  none: { padding: space.lg, gap: space.md },
  listCard: {
    marginHorizontal: space.lg,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
}));
