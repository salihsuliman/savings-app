import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { DayHeader } from '@/components/DayHeader';
import { Icon } from '@/components/Icon';
import { TransactionRow } from '@/components/TransactionRow';
import { Card, EmptyState, ErrorState, ListSkeleton } from '@/components/ui';
import { ruleName } from '@/features/pockets/model';
import { useDeleteHideRule, useHideRules } from '@/features/transactions/hide';
import { type FeedItem, groupByDay, kindLabel } from '@/features/transactions/model';
import { monthFilter, useForgetMonth, useShownMonth } from '@/features/transactions/month';
import { EarlierButton, MonthBar } from '@/features/transactions/MonthBar';
import { useFirstMonth, useTransactionFeed } from '@/features/transactions/queries';
import { monthLabel, monthOf } from '@/lib/month';
import { makeStyles, useTheme } from '@/theme/theme';
import { fontSize, minTap, space } from '@/theme/tokens';

const SCOPE = 'hidden';
const openTransaction = (id: string) =>
  router.push({ pathname: '/transaction/[id]', params: { id } });

/** Everything hidden, and what's set to hide itself. */
export default function HiddenScreen() {
  const styles = useStyles();
  const shown = useShownMonth(SCOPE);
  useForgetMonth(SCOPE);
  const oldest = useFirstMonth(null, true);
  const first = oldest ?? monthOf(new Date());
  const { month, earlier } = monthFilter(shown, first);
  const feed = useTransactionFeed({
    search: '',
    accountId: null,
    pocketId: null,
    hidden: true,
    month,
  });
  const items = useMemo(() => groupByDay(feed.data?.pages.flat() ?? [], () => false), [feed.data]);

  return (
    <View style={styles.screen} testID="hidden-screen">
      <FlashList<FeedItem>
        key={month ?? 'all'}
        testID="hidden-list"
        data={items}
        keyExtractor={(item) => item.key}
        getItemType={(item) => item.type}
        renderItem={({ item }) =>
          item.type === 'day' ? (
            <DayHeader day={item.day} spentPence={0} inPence={0} />
          ) : (
            <TransactionRow tx={item.tx} onPress={openTransaction} showAccount />
          )
        }
        onEndReached={() => {
          if (feed.hasNextPage && !feed.isFetchingNextPage) feed.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        maintainVisibleContentPosition={{ disabled: true }}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.muted}>
              These don’t show in your lists or count as spent. Open one to bring it back.
            </Text>
            <Rules />
            <MonthBar scope={SCOPE} month={shown} first={first} margin={false} />
          </View>
        }
        ListEmptyComponent={
          <View style={styles.pad}>
            {feed.isPending ? (
              <ListSkeleton rows={3} />
            ) : feed.isError ? (
              <ErrorState
                message="Couldn't load hidden transactions."
                onRetry={() => feed.refetch()}
                testID="hidden-error"
              />
            ) : (
              <EmptyState
                testID="hidden-empty"
                title={
                  month && oldest ? `Nothing hidden in ${monthLabel(month)}` : 'Nothing hidden'
                }
                body={oldest ? undefined : 'To hide a transaction, open it and tap Hide.'}
              />
            )}
          </View>
        }
        ListFooterComponent={
          <View style={styles.pad}>
            {feed.isFetchingNextPage ? (
              <ListSkeleton rows={2} />
            ) : (
              earlier && !feed.hasNextPage && <EarlierButton scope={SCOPE} earlier={earlier} />
            )}
          </View>
        }
      />
    </View>
  );
}

function Rules() {
  const { colors } = useTheme();
  const styles = useStyles();
  const rules = useHideRules();
  const remove = useDeleteHideRule();
  if (!rules.data?.length) return null;
  return (
    <Card style={styles.rules} testID="hidden-rules">
      <Text style={styles.rulesTitle} accessibilityRole="header">
        Hidden every time
      </Text>
      {rules.data.map((r) => (
        <View key={r.id} style={styles.rule}>
          <Text style={styles.ruleName}>
            {ruleName(r.match_key)}
            {r.kind === 'spend' ? '' : ` (${kindLabel[r.kind].toLowerCase()})`}
          </Text>
          <Pressable
            onPress={() => remove.mutate(r.id)}
            disabled={remove.isPending}
            accessibilityRole="button"
            accessibilityLabel={`Stop hiding new ones from ${ruleName(r.match_key)}`}
            testID={`hide-rule-remove-${r.id}`}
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
          Couldn’t change that. Check your connection and try again.
        </Text>
      )}
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { padding: space.lg, gap: space.lg },
  pad: { padding: space.lg },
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
}));
