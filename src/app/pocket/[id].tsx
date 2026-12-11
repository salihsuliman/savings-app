import { FlashList } from '@shopify/flash-list';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { DayHeader } from '@/components/DayHeader';
import { Money } from '@/components/Money';
import { TransactionRow } from '@/components/TransactionRow';
import {
  Card,
  EmptyState,
  ErrorState,
  ListSkeleton,
  ProgressBar,
  StatusPill,
} from '@/components/ui';
import { useCurrentPeriod, usePocketSummary } from '@/features/home/queries';
import {
  pocketErrorMessage,
  type PocketWithSpend,
  ruleName,
  withSpend,
} from '@/features/pockets/model';
import { useDeleteRule, usePocketRules, usePockets } from '@/features/pockets/queries';
import { useRefresh } from '@/features/sync/useSync';
import { type FeedItem, groupByDay } from '@/features/transactions/model';
import { useTransactionFeed } from '@/features/transactions/queries';
import { daysLeftInPeriod, formatMoneyShort, longDate, moneyLabel } from '@/lib/format';
import { makeStyles, useTheme } from '@/theme/theme';
import { fontSize, minTap, radius, space } from '@/theme/tokens';
import { Icon } from '@/components/Icon';

const openTransaction = (id: string) =>
  router.push({ pathname: '/transaction/[id]', params: { id } });

/** One pocket: this month's progress, its "every time" merchants, and its transactions. */
export default function PocketScreen() {
  const styles = useStyles();

  const { id } = useLocalSearchParams<{ id: string }>();
  const pockets = usePockets();
  const period = useCurrentPeriod();
  const summary = usePocketSummary(period.data);
  const feed = useTransactionFeed({ search: '', accountId: null, pocketId: id });
  const refresh = useRefresh();

  const items = useMemo(() => groupByDay(feed.data?.pages.flat() ?? []), [feed.data]);
  const found = pockets.data?.find((p) => p.id === id);
  const loading = pockets.isPending || period.isPending || (!!period.data && summary.isPending);
  const failed = pockets.isError || period.isError || summary.isError;

  return (
    <View style={styles.screen} testID="pocket-screen">
      <Stack.Screen options={{ title: found?.name ?? 'Pocket' }} />
      {loading ? (
        <ListSkeleton testID="pocket-loading" />
      ) : failed ? (
        <View style={styles.pad}>
          <ErrorState
            message="Couldn't load this pocket."
            testID="pocket-error"
            onRetry={() => {
              pockets.refetch();
              period.refetch();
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
              periodStart={period.data.period_start}
              periodEnd={period.data.period_end}
            />
          }
          ListFooterComponent={
            feed.isFetchingNextPage ? <ListSkeleton rows={2} /> : <View style={styles.footer} />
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
  periodStart,
  periodEnd,
}: {
  pocket: PocketWithSpend;
  periodStart: string;
  periodEnd: string;
}) {
  const { colors, pocketColor } = useTheme();
  const styles = useStyles();

  const c = pocketColor(pocket.color);
  const { budgetPence, spentPence } = pocket;
  const left = budgetPence === null ? null : budgetPence - spentPence;
  const over = left !== null && left < 0;
  const days = daysLeftInPeriod(periodEnd);
  const spentLine = `${formatMoneyShort(spentPence)} spent of ${formatMoneyShort(budgetPence ?? 0)} · ${days} ${days === 1 ? 'day' : 'days'} left`;

  return (
    <View style={styles.header}>
      <View style={[styles.hero, { backgroundColor: c.bg }]} testID="pocket-hero">
        <Text style={styles.emoji} accessible={false}>
          {pocket.emoji ?? '•'}
        </Text>
        {pocket.archived_at && <StatusPill label="Archived" tone="warning" />}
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
              accessibilityLabel={`${moneyLabel(spentPence)} spent of ${moneyLabel(budgetPence)}, ${days} days left`}>
              {spentLine}
            </Text>
          </>
        ) : (
          <Text style={[styles.heroText, { color: c.fg }]}>Since {longDate(periodStart)}</Text>
        )}
      </View>
      {pocket.description && <Text style={styles.muted}>{pocket.description}</Text>}
      <Button
        label="Edit pocket"
        variant="secondary"
        testID="pocket-edit"
        onPress={() => router.push({ pathname: '/pocket-form', params: { id: pocket.id } })}
      />
      <Rules pocketId={pocket.id} />
    </View>
  );
}

function Rules({ pocketId }: { pocketId: string }) {
  const { colors } = useTheme();
  const styles = useStyles();

  const rules = usePocketRules(pocketId);
  const remove = useDeleteRule();
  if (!rules.data?.length) return null;
  return (
    <Card style={styles.rules} testID="pocket-rules">
      <Text style={styles.rulesTitle} accessibilityRole="header">
        Goes here every time
      </Text>
      {rules.data.map((r) => (
        <View key={r.id} style={styles.rule}>
          <Text style={styles.ruleName}>{ruleName(r.match_key)}</Text>
          <Pressable
            onPress={() => remove.mutate(r.id)}
            disabled={remove.isPending}
            accessibilityRole="button"
            accessibilityLabel={`Stop sending ${ruleName(r.match_key)} here`}
            testID={`rule-remove-${r.id}`}
            style={styles.ruleRemove}>
            <Icon
              name={{ ios: 'xmark', android: 'close' }}
              tintColor={colors.textMuted}
              size={18}
            />
          </Pressable>
        </View>
      ))}
      {remove.isError && (
        <Text style={styles.error} accessibilityRole="alert">
          {pocketErrorMessage(remove.error)}
        </Text>
      )}
    </Card>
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
  rules: { gap: space.xs },
  rulesTitle: { fontSize: fontSize.body, fontWeight: '700', color: colors.text },
  rule: { flexDirection: 'row', alignItems: 'center', minHeight: minTap },
  ruleName: { flex: 1, fontSize: fontSize.body, color: colors.text },
  ruleRemove: {
    minWidth: minTap,
    minHeight: minTap,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: { fontSize: fontSize.body, color: colors.overBudget },
  footer: { height: space.xxl },
}));
