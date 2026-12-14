import { router } from 'expo-router';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccountCard } from '@/components/AccountCard';
import { Button } from '@/components/Button';
import { Money } from '@/components/Money';
import { PocketGrid } from '@/components/PocketGrid';
import { SavingsCard } from '@/components/SavingsCard';
import {
  CustomiseButton,
  HeaderButtons,
  ScreenTitle,
  SettingsButton,
  SyncNotice,
} from '@/components/Screen';
import { TransactionRow } from '@/components/TransactionRow';
import {
  Card,
  Divider,
  EmptyState,
  ErrorState,
  ListSkeleton,
  ProgressBar,
  Section,
  Skeleton,
} from '@/components/ui';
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
import { SearchField, useSearch } from '@/features/transactions/Search';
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
import { font, fontSize, layout, radius, space } from '@/theme/tokens';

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
  // A search looks through every month and shows the best few; See all has the rest.
  const search = useSearch();
  const recentLimit = search.searching ? 8 : 6;
  const recent = useRecentTransactions(recentLimit, search.searching ? null : month, search.query);
  const seeAll = () => {
    showMonth('transactions', recentMonth);
    router.push({
      pathname: '/transactions',
      params: search.searching ? { q: search.query } : {},
    });
  };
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
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        // iOS: keep the search field above the keyboard.
        automaticallyAdjustKeyboardInsets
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
          eyebrow={todayLabel()}
          title={greeting()}
          right={
            <HeaderButtons>
              <CustomiseButton />
              <SettingsButton />
            </HeaderButtons>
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
            <Section
              title="Pockets"
              testID="home-pockets"
              action={{
                label: hasOwnPockets ? 'See all' : 'New pocket',
                accessibilityLabel: hasOwnPockets ? 'See all pockets' : 'New pocket',
                onPress: () => router.push(hasOwnPockets ? '/pockets' : '/pocket-form'),
                testID: 'home-pockets-link',
              }}>
              <PocketGrid pockets={withSpend(pockets, summary.data)} onPress={openPocket} />
            </Section>
          )}

        {!loading &&
          !failed &&
          shown('savings') &&
          buckets &&
          buckets.length > 0 &&
          savings.data && (
            <Section title="Savings" testID="home-savings">
              <View style={[styles.pad, styles.savings]}>
                {withProgress(buckets, savings.data).map((b) => (
                  <SavingsCard key={b.id} bucket={b} onPress={openBucket} />
                ))}
              </View>
            </Section>
          )}

        {!loading && !failed && accounts.data.length > 0 && shown('recent') && (
          <Section
            title="Recent"
            action={{
              label: 'See all',
              accessibilityLabel: 'See all transactions',
              // Carry the month and search over, so "all" is all of what's being looked at.
              onPress: seeAll,
              testID: 'home-see-all',
            }}>
            <View style={[styles.pad, styles.recentTools]}>
              <SearchField
                value={search.text}
                onChangeText={search.setText}
                label="Search transactions"
                testID="home-search"
              />
              <MonthBar
                scope={SCOPE}
                month={recentMonth}
                first={first}
                searching={search.searching}
                margin={false}
              />
            </View>
            <View style={styles.pad}>
              <Card flush>
                {recent.isPending ? (
                  <ListSkeleton rows={4} />
                ) : recent.isError ? (
                  <ErrorState
                    message="Couldn't load recent transactions."
                    onRetry={() => recent.refetch()}
                    testID="home-recent-error"
                  />
                ) : recent.data.length === 0 && search.searching ? (
                  <View style={styles.none} testID="home-no-results">
                    <Text style={styles.muted}>No matching transactions.</Text>
                  </View>
                ) : recent.data.length === 0 ? (
                  <View style={styles.none}>
                    <Text style={styles.muted}>
                      {month ? `Nothing in ${monthLabel(month)}.` : 'No transactions yet.'}
                    </Text>
                    {earlier && <EarlierButton scope={SCOPE} earlier={earlier} />}
                  </View>
                ) : (
                  recent.data.map((tx, i) => (
                    <View key={tx.id}>
                      {i > 0 && <Divider inset={space.lg + 52} />}
                      <TransactionRow tx={tx} onPress={openTransaction} compact />
                    </View>
                  ))
                )}
              </Card>
              {search.searching && recent.data?.length === recentLimit && (
                <Button
                  label="See all results"
                  variant="plain"
                  onPress={seeAll}
                  testID="home-search-all"
                />
              )}
            </View>
          </Section>
        )}
        {!loading && !failed && accounts.data.length > 0 && (
          <View style={styles.pad}>
            <Button
              label="Customise Home"
              variant="plain"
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

  const budgetLine =
    n.budgetPence !== null && n.leftPence !== null
      ? {
          text:
            n.leftPence < 0
              ? `${formatMoneyShort(-n.leftPence)} over budget`
              : `${formatMoneyShort(n.leftPence)} left`,
          a11y:
            n.leftPence < 0
              ? `${moneyLabel(-n.leftPence)} over budget, ${days} ${dayWord} left`
              : `${moneyLabel(n.leftPence)} left for ${days} ${dayWord}`,
          used: (n.budgetPence - n.leftPence) / n.budgetPence,
          over: n.leftPence < 0,
        }
      : null;

  return (
    <>
      <View style={styles.headline} testID="home-headline">
        {shown('balance') && n.balanceAccounts > 0 && (
          <>
            <Text style={styles.label}>Total balance</Text>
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

      {(shown('spent') || budgetLine) && (
        <View style={styles.pad}>
          <Card style={styles.month} testID="home-overview">
            {shown('spent') && (
              <View style={styles.monthTop}>
                <Text style={styles.label}>Spent {periodWord}</Text>
                {spent === undefined ? (
                  <Skeleton width={140} height={34} />
                ) : (
                  <Money
                    pence={toPence(spent)}
                    currency={n.currency}
                    size="heading"
                    testID="home-spent"
                  />
                )}
                <Text style={styles.muted}>{spentCaption(leftOut)}</Text>
              </View>
            )}
            {budgetLine ? (
              <View style={styles.budget} testID="home-budget">
                <View style={styles.budgetRow}>
                  <Text
                    style={[styles.budgetText, budgetLine.over && { color: colors.overBudget }]}
                    accessibilityLabel={budgetLine.a11y}>
                    {budgetLine.text}
                  </Text>
                  <Text style={styles.muted}>
                    {days} {dayWord} to go
                  </Text>
                </View>
                <ProgressBar
                  value={budgetLine.used}
                  over={budgetLine.over}
                  label="Budget used this period"
                />
              </View>
            ) : (
              <Text style={styles.muted}>
                {days} {dayWord} left {periodWord}
              </Text>
            )}
          </Card>
        </View>
      )}
    </>
  );
}

/** "Good morning" and so on, by the phone's clock. */
function greeting(now = new Date()) {
  const h = now.getHours();
  return h < 5
    ? 'Good evening'
    : h < 12
      ? 'Good morning'
      : h < 18
        ? 'Good afternoon'
        : 'Good evening';
}

/** "Friday 13 December". */
function todayLabel(now = new Date()) {
  return now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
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
  content: { paddingBottom: space.xxl * 2, gap: layout.section },
  pad: { paddingHorizontal: layout.gutter },
  recentTools: { gap: space.sm },
  headline: { paddingHorizontal: layout.gutter, gap: 2 },
  label: { fontFamily: font.medium, fontSize: fontSize.caption + 1, color: colors.textMuted },
  muted: { fontFamily: font.regular, fontSize: fontSize.caption + 1, color: colors.textMuted },
  cards: { paddingHorizontal: layout.gutter, gap: space.md, paddingVertical: 4 },
  month: { gap: space.lg },
  monthTop: { gap: 2 },
  budget: { gap: space.sm },
  budgetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: space.sm,
  },
  budgetText: { fontFamily: font.semibold, fontSize: fontSize.body, color: colors.text },
  savings: { gap: space.md },
  none: { padding: space.lg, gap: space.md },
}));
