import { FlashList } from '@shopify/flash-list';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { DayHeader } from '@/components/DayHeader';
import { Money } from '@/components/Money';
import { TransactionRow } from '@/components/TransactionRow';
import {
  EmptyState,
  ErrorState,
  ListSkeleton,
  ProgressBar,
  Skeleton,
  StatusPill,
} from '@/components/ui';
import { usePocketSummary } from '@/features/home/queries';
import { type PocketWithSpend, withSpend } from '@/features/pockets/model';
import { usePockets } from '@/features/pockets/queries';
import { Breakdown } from '@/features/pockets/Breakdown';
import { useRefresh } from '@/features/sync/useSync';
import { type FeedItem, groupByDay } from '@/features/transactions/model';
import {
  monthFilter,
  type Shown,
  showMonth,
  useForgetMonth,
  useShownMonth,
} from '@/features/transactions/month';
import { EarlierButton, MonthBar } from '@/features/transactions/MonthBar';
import { SearchField, useSearch } from '@/features/transactions/Search';
import { useFirstMonth, useTransactionFeed } from '@/features/transactions/queries';
import { daysLeftInPeriod, formatMoneyShort, moneyLabel } from '@/lib/format';
import { monthBounds, monthLabel, monthOf } from '@/lib/month';
import { makeStyles, useTheme } from '@/theme/theme';
import { font, fontSize, layout, radius, space } from '@/theme/tokens';

const openTransaction = (id: string) =>
  router.push({ pathname: '/transaction/[id]', params: { id } });

/** One pocket: this month's progress, its "every time" merchants, and its transactions. */
export default function PocketScreen() {
  const styles = useStyles();
  const { pocketColor } = useTheme();

  const { id } = useLocalSearchParams<{ id: string }>();
  const pockets = usePockets();
  const now = monthOf(new Date());
  const scope = `pocket:${id}`;
  const shown = useShownMonth(scope);
  useForgetMonth(scope);
  const first = useFirstMonth(id) ?? now;
  const { month, earlier } = monthFilter(shown, first);
  // A search looks through every month; the header stays on the one chosen.
  const search = useSearch();
  const listMonth = search.searching ? null : month;
  const summary = usePocketSummary({
    period_start: monthBounds(month ?? first).from,
    period_end: monthBounds(month ?? now).to,
  });
  const feed = useTransactionFeed({
    search: search.query,
    accountId: null,
    pocketId: id,
    month: listMonth,
  });
  const refresh = useRefresh();

  const items = useMemo(() => groupByDay(feed.data?.pages.flat() ?? [], () => true), [feed.data]);
  const found = pockets.data?.find((p) => p.id === id);
  const failed = pockets.isError || summary.isError;

  return (
    <View style={styles.screen} testID="pocket-screen">
      <Stack.Screen
        options={{
          title: found?.name ?? 'Pocket',
          headerRight: () =>
            found ? (
              <Pressable
                onPress={() => router.push({ pathname: '/pocket-form', params: { id: found.id } })}
                accessibilityRole="button"
                accessibilityLabel={`Edit ${found.name}`}
                testID="pocket-edit"
                hitSlop={8}
                style={styles.edit}>
                <Text style={styles.editText}>Edit</Text>
              </Pressable>
            ) : null,
        }}
      />
      {pockets.isPending ? (
        <ListSkeleton testID="pocket-loading" />
      ) : failed ? (
        <View style={styles.pad}>
          <ErrorState
            message="Couldn't load this pocket."
            testID="pocket-error"
            onRetry={() => {
              pockets.refetch();
              summary.refetch();
            }}
          />
        </View>
      ) : !found ? (
        <View style={styles.pad}>
          <ErrorState message="This pocket no longer exists." testID="pocket-missing" />
        </View>
      ) : (
        <>
          <SearchField
            value={search.text}
            onChangeText={search.setText}
            label={`Search ${found.name}`}
            testID="pocket-search"
            style={styles.search}
          />
          <FlashList<FeedItem>
            // A new list starts from the top.
            key={listMonth ?? 'all'}
            testID="pocket-list"
            data={items}
            keyExtractor={(item) => item.key}
            getItemType={(item) => item.type}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) =>
              item.type === 'day' ? (
                <DayHeader day={item.day} spentPence={item.spentPence} inPence={item.inPence} />
              ) : (
                <TransactionRow tx={item.tx} onPress={openTransaction} showAccount />
              )
            }
            onEndReached={() => {
              if (feed.hasNextPage && !feed.isFetchingNextPage) feed.fetchNextPage();
            }}
            onEndReachedThreshold={0.5}
            // For chat-style lists; here it made the first rows jump as they were laid out.
            maintainVisibleContentPosition={{ disabled: true }}
            refreshing={refresh.refreshing}
            onRefresh={refresh.onRefresh}
            ListHeaderComponent={
              <Header
                pocket={withSpend([found], summary.data ?? [])[0]}
                ready={!!summary.data}
                shown={shown}>
                <MonthBar
                  scope={scope}
                  month={shown}
                  first={first}
                  searching={search.searching}
                  margin={false}
                />
                {!search.searching && (
                  <Breakdown
                    pocketId={found.id}
                    from={monthBounds(month ?? first).from}
                    to={monthBounds(month ?? now).to}
                    color={pocketColor(found.color).fg}
                  />
                )}
              </Header>
            }
            ListFooterComponent={
              feed.isFetchingNextPage ? (
                <ListSkeleton rows={2} />
              ) : (
                <View style={styles.footer}>
                  {earlier && !search.searching && !feed.hasNextPage && items.length > 0 && (
                    <EarlierButton scope={scope} earlier={earlier} />
                  )}
                </View>
              )
            }
            ListEmptyComponent={
              feed.isPending ? (
                <ListSkeleton rows={4} />
              ) : feed.isError ? (
                <View style={styles.pad}>
                  <ErrorState
                    message="Couldn't load its transactions."
                    onRetry={() => feed.refetch()}
                    testID="pocket-feed-error"
                  />
                </View>
              ) : search.searching ? (
                <View style={styles.pad}>
                  <EmptyState
                    testID="pocket-no-results"
                    title="No matching transactions"
                    body="Nothing in this pocket matches, in any month."
                    action={{
                      label: 'Clear search',
                      onPress: () => search.setText(''),
                      testID: 'pocket-search-reset',
                    }}
                  />
                </View>
              ) : month && earlier ? (
                <View style={styles.pad}>
                  <EmptyState
                    testID="pocket-month-empty"
                    title={`Nothing in ${monthLabel(month)}`}
                    action={{
                      label: `See ${monthLabel(earlier)}`,
                      onPress: () => showMonth(scope, earlier),
                      testID: 'pocket-earlier',
                    }}
                  />
                </View>
              ) : (
                <View style={styles.pad}>
                  <EmptyState
                    testID="pocket-empty"
                    title="Nothing in here yet"
                    body="Open a transaction and tap Move to put it in this pocket."
                    action={{
                      label: 'See transactions',
                      onPress: () => router.push('/transactions'),
                      testID: 'pocket-empty-transactions',
                    }}
                  />
                </View>
              )
            }
          />
        </>
      )}
    </View>
  );
}

function Header({
  pocket,
  ready,
  shown,
  children,
}: {
  pocket: PocketWithSpend;
  /** False while the month's total is loading. */
  ready: boolean;
  shown: Shown;
  children: React.ReactNode;
}) {
  const { colors, pocketColor } = useTheme();
  const styles = useStyles();

  const c = pocketColor(pocket.color);
  const { spentPence } = pocket;
  const now = monthOf(new Date());
  // A budget is for one month, so it says nothing about all of them together.
  const budgetPence = shown === 'all' ? null : pocket.budgetPence;
  const left = budgetPence === null ? null : budgetPence - spentPence;
  const over = left !== null && left < 0;
  const days = daysLeftInPeriod(monthBounds(now).to);
  const daysLeft = shown === now ? ` · ${days} ${days === 1 ? 'day' : 'days'} left` : '';
  const spentLine = `${formatMoneyShort(spentPence)} spent of ${formatMoneyShort(budgetPence ?? 0)}${daysLeft}`;

  return (
    <View style={styles.header}>
      <View style={styles.hero} testID="pocket-hero">
        <View style={styles.heroTop}>
          <View style={[styles.badge, { backgroundColor: c.bg }]}>
            <Text style={styles.emoji} accessible={false} allowFontScaling={false}>
              {pocket.emoji ?? '•'}
            </Text>
          </View>
          {pocket.archived_at && <StatusPill label="Archived" tone="warning" />}
        </View>
        {!ready ? (
          <Skeleton width="60%" height={36} />
        ) : (
          <>
            <View style={styles.amount}>
              <Money
                pence={left === null ? spentPence : Math.abs(left)}
                size="display"
                signMode="never"
                style={over ? { color: colors.overBudget } : null}
                accessibilitySuffix={left === null ? 'spent' : over ? 'over budget' : 'left'}
                testID="pocket-amount"
              />
              <Text style={styles.heroUnit}>
                {left === null ? 'spent' : over ? 'over' : 'left'}
              </Text>
            </View>
            {budgetPence !== null ? (
              <>
                <ProgressBar
                  value={spentPence / budgetPence}
                  over={over}
                  label={`${pocket.name} budget used`}
                  color={c.fg}
                  trackColor={colors.tileTrack}
                />
                <Text
                  style={styles.heroText}
                  accessibilityLabel={`${moneyLabel(spentPence)} spent of ${moneyLabel(budgetPence)}${daysLeft}`}>
                  {spentLine}
                </Text>
              </>
            ) : (
              <Text style={styles.heroText}>
                {shown === 'all' ? 'All time' : `In ${monthLabel(shown)}`}
              </Text>
            )}
          </>
        )}
      </View>
      {children}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  pad: { padding: layout.gutter },
  search: { marginHorizontal: layout.gutter, marginTop: space.sm },
  header: {
    paddingHorizontal: layout.gutter,
    paddingTop: space.lg,
    paddingBottom: space.sm,
    gap: space.lg,
  },
  hero: {
    borderRadius: radius.card,
    padding: space.xl,
    gap: space.md,
    backgroundColor: colors.surface,
    boxShadow: colors.cardShadow,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontFamily: font.regular, fontSize: 24 },
  amount: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: space.sm },
  heroUnit: { fontFamily: font.medium, fontSize: fontSize.title, color: colors.textMuted },
  heroText: { fontFamily: font.regular, fontSize: fontSize.caption + 1, color: colors.textMuted },
  edit: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  editText: { fontFamily: font.medium, fontSize: fontSize.body, color: colors.accent },
  footer: { minHeight: space.xxl, padding: space.lg },
}));
