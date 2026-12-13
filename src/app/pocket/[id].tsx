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
import { useFirstMonth, useTransactionFeed } from '@/features/transactions/queries';
import { daysLeftInPeriod, formatMoneyShort, moneyLabel } from '@/lib/format';
import { monthBounds, monthLabel, monthOf } from '@/lib/month';
import { makeStyles, useTheme } from '@/theme/theme';
import { fontSize, radius, space } from '@/theme/tokens';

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
  const summary = usePocketSummary({
    period_start: monthBounds(month ?? first).from,
    period_end: monthBounds(month ?? now).to,
  });
  const feed = useTransactionFeed({ search: '', accountId: null, pocketId: id, month });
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
        <FlashList<FeedItem>
          // A new list starts from the top.
          key={month ?? 'all'}
          testID="pocket-list"
          data={items}
          keyExtractor={(item) => item.key}
          getItemType={(item) => item.type}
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
              <MonthBar scope={scope} month={shown} first={first} margin={false} />
              <Breakdown
                pocketId={found.id}
                from={monthBounds(month ?? first).from}
                to={monthBounds(month ?? now).to}
                color={pocketColor(found.color).fg}
              />
            </Header>
          }
          ListFooterComponent={
            feed.isFetchingNextPage ? (
              <ListSkeleton rows={2} />
            ) : (
              <View style={styles.footer}>
                {earlier && !feed.hasNextPage && items.length > 0 && (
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
      <View style={[styles.hero, { backgroundColor: c.bg }]} testID="pocket-hero">
        <Text style={styles.emoji} accessible={false}>
          {pocket.emoji ?? '•'}
        </Text>
        {pocket.archived_at && <StatusPill label="Archived" tone="warning" />}
        {!ready ? (
          <Skeleton width="60%" height={36} />
        ) : (
          <>
            <View style={styles.amount}>
              <Money
                pence={left === null ? spentPence : Math.abs(left)}
                size="heading"
                signMode="never"
                style={{ color: c.fg }}
                accessibilitySuffix={left === null ? 'spent' : over ? 'over budget' : 'left'}
                testID="pocket-amount"
              />
              <Text style={[styles.heroText, { color: c.fg }]}>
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
                  style={[styles.heroText, { color: c.fg }]}
                  accessibilityLabel={`${moneyLabel(spentPence)} spent of ${moneyLabel(budgetPence)}${daysLeft}`}>
                  {spentLine}
                </Text>
              </>
            ) : (
              <Text style={[styles.heroText, { color: c.fg }]}>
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
  pad: { padding: space.lg },
  header: { padding: space.lg, gap: space.lg },
  hero: { borderRadius: radius.tile, padding: space.xl, gap: space.sm },
  emoji: { fontSize: 36 },
  amount: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: space.sm },
  heroText: { fontSize: fontSize.body, fontWeight: '600' },
  muted: { fontSize: fontSize.body, color: colors.textMuted, lineHeight: 22 },
  edit: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  editText: { fontSize: fontSize.body, color: colors.accent, fontWeight: '600' },
  footer: { minHeight: space.xxl, padding: space.lg },
}));
