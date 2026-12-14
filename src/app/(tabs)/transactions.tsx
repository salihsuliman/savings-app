import { FlashList } from '@shopify/flash-list';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DayHeader } from '@/components/DayHeader';
import { ScreenTitle, SyncNotice } from '@/components/Screen';
import { TransactionRow } from '@/components/TransactionRow';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui';
import { bankName } from '@/features/accounts/banks';
import { useAccountOverview } from '@/features/accounts/queries';
import { useAnyHidden } from '@/features/transactions/hide';
import { type FeedItem, groupByDay } from '@/features/transactions/model';
import { monthFilter, showMonth, useShownMonth } from '@/features/transactions/month';
import { EarlierButton, MonthBar } from '@/features/transactions/MonthBar';
import { SearchField, useSearch } from '@/features/transactions/Search';
import {
  useFirstMonth,
  usePocketOptions,
  useTransactionFeed,
} from '@/features/transactions/queries';
import { useRefresh } from '@/features/sync/useSync';
import { monthLabel, monthOf, shiftMonth } from '@/lib/month';
import { makeStyles } from '@/theme/theme';
import { font, fontSize, layout, maxFontScale, minTap, radius, space } from '@/theme/tokens';

const SCOPE = 'transactions';

export default function TransactionsScreen() {
  const styles = useStyles();

  const params = useLocalSearchParams<{ account?: string; pocket?: string; q?: string }>();
  const accountId = params.account || null;
  const pocketId = params.pocket || null;
  const {
    text: search,
    setText: setSearch,
    query: debouncedSearch,
    searching,
  } = useSearch(params.q ?? '');
  // Home's search hands over what was typed there.
  useEffect(() => {
    if (params.q === undefined) return;
    setSearch(params.q);
    router.setParams({ q: undefined });
  }, [params.q, setSearch]);

  // A search looks through everything; otherwise one month at a time.
  const shown = useShownMonth(SCOPE);
  const first = useFirstMonth() ?? monthOf(new Date());
  const { month, earlier } = monthFilter(searching ? 'all' : shown, first);

  const feed = useTransactionFeed({ search: debouncedSearch, accountId, pocketId, month });
  const accounts = useAccountOverview();
  const pockets = usePocketOptions();
  const anyHidden = useAnyHidden();
  const refresh = useRefresh();

  const rows = useMemo(() => feed.data?.pages.flat() ?? [], [feed.data]);
  const items = useMemo(() => groupByDay(rows), [rows]);
  const filtered = !!accountId || !!pocketId || searching;

  const setFilter = (key: 'account' | 'pocket', id: string | null) =>
    router.setParams({ [key]: id ?? undefined });
  const clearAll = () => {
    setSearch('');
    router.setParams({ account: undefined, pocket: undefined });
  };
  const openTransaction = (id: string) =>
    router.push({ pathname: '/transaction/[id]', params: { id } });

  return (
    <SafeAreaView style={styles.safe} edges={['top']} testID="transactions-screen">
      <ScreenTitle title="Transactions" />
      <SearchField
        value={search}
        onChangeText={setSearch}
        label="Search transactions"
        testID="transactions-search"
        style={styles.search}
      />

      <MonthBar
        scope={SCOPE}
        month={shown}
        first={first}
        searching={searching}
        withTotal={!accountId && !pocketId}
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
        style={styles.chipBar}
        testID="transactions-filters">
        <Chip
          label="All"
          selected={!accountId && !pocketId}
          onPress={() => router.setParams({ account: undefined, pocket: undefined })}
          testID="filter-all"
        />
        {(accounts.data ?? []).map((a) => (
          <Chip
            key={a.id}
            label={`${bankName(a.institution)} · ${a.name}`}
            selected={accountId === a.id}
            onPress={() => setFilter('account', accountId === a.id ? null : a.id)}
            testID={`filter-account-${a.id}`}
          />
        ))}
        {(pockets.data ?? []).map((p) => (
          <Chip
            key={p.id}
            label={`${p.emoji ? `${p.emoji} ` : ''}${p.name}`}
            selected={pocketId === p.id}
            onPress={() => setFilter('pocket', pocketId === p.id ? null : p.id)}
            testID={`filter-pocket-${p.id}`}
          />
        ))}
        {anyHidden && (
          <Chip
            label="Hidden"
            selected={false}
            onPress={() => router.push('/hidden')}
            testID="filter-hidden"
          />
        )}
      </ScrollView>

      <SyncNotice message={refresh.message} onDismiss={refresh.dismiss} />

      {feed.isPending ? (
        <ListSkeleton testID="transactions-loading" />
      ) : feed.isError ? (
        <View style={styles.pad}>
          <ErrorState
            message="Couldn't load transactions."
            onRetry={() => feed.refetch()}
            testID="transactions-error"
          />
        </View>
      ) : (
        <FlashList<FeedItem>
          // A new list starts from the top.
          key={month ?? 'all'}
          testID="transactions-list"
          data={items}
          keyExtractor={(item) => item.key}
          getItemType={(item) => item.type}
          renderItem={({ item }) =>
            item.type === 'day' ? (
              <DayHeader day={item.day} spentPence={item.spentPence} inPence={item.inPence} />
            ) : (
              <TransactionRow tx={item.tx} onPress={openTransaction} showAccount={!accountId} />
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
          keyboardDismissMode="on-drag"
          ListFooterComponent={
            feed.isFetchingNextPage ? (
              <ListSkeleton rows={2} />
            ) : (
              <View style={styles.footer}>
                {earlier && !feed.hasNextPage && items.length > 0 && (
                  <EarlierButton scope={SCOPE} earlier={earlier} />
                )}
              </View>
            )
          }
          ListEmptyComponent={
            <View style={styles.pad}>
              {filtered ? (
                <EmptyState
                  testID="transactions-no-results"
                  title={
                    month ? `Nothing here in ${monthLabel(month)}` : 'No matching transactions'
                  }
                  body={
                    month
                      ? 'Try another month, or clear the filters.'
                      : 'Try a different search, or clear the filters.'
                  }
                  action={{
                    label: 'Clear filters',
                    onPress: clearAll,
                    testID: 'transactions-clear',
                  }}
                />
              ) : earlier ? (
                <EmptyState
                  testID="transactions-month-empty"
                  title={`Nothing in ${monthLabel(shiftMonth(earlier, 1))}`}
                  action={{
                    label: `See ${monthLabel(earlier)}`,
                    onPress: () => showMonth(SCOPE, earlier),
                    testID: 'transactions-earlier',
                  }}
                />
              ) : (
                <EmptyState
                  testID="transactions-empty"
                  title="No transactions yet"
                  body="Pull down to sync with your banks."
                />
              )}
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

function Chip({
  label,
  selected,
  onPress,
  testID,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  testID: string;
}) {
  const styles = useStyles();

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`Filter: ${label}`}
      style={[styles.chip, selected && styles.chipSelected]}>
      <Text
        style={[styles.chipText, selected && styles.chipTextSelected]}
        maxFontSizeMultiplier={maxFontScale.display}>
        {label}
      </Text>
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.background },
  pad: { padding: space.lg },
  search: { marginHorizontal: layout.gutter },
  chipBar: { flexGrow: 0 },
  chips: { paddingHorizontal: layout.gutter, paddingVertical: space.md, gap: space.sm },
  chip: {
    minHeight: minTap - 4,
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    boxShadow: colors.cardShadow,
  },
  chipSelected: { backgroundColor: colors.text, boxShadow: 'none' },
  chipText: { fontFamily: font.medium, fontSize: fontSize.caption, color: colors.text },
  chipTextSelected: { color: colors.background },
  footer: { minHeight: space.xxl, padding: space.lg },
}));
