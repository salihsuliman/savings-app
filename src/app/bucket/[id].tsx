import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BankLogo } from '@/components/BankLogo';
import { Button } from '@/components/Button';
import { Money } from '@/components/Money';
import { TransactionRow } from '@/components/TransactionRow';
import { Card, ErrorState, ListSkeleton, ProgressBar, StatusPill } from '@/components/ui';
import { bankName } from '@/features/accounts/banks';
import {
  bucketErrorMessage,
  type BucketWithProgress,
  projectionText,
  withProgress,
} from '@/features/savings/model';
import {
  type SavingsEntry,
  useBuckets,
  useDeleteEntry,
  useSavingsEntries,
  useSavingsSummary,
} from '@/features/savings/queries';
import { monthFilter, useForgetMonth, useShownMonth } from '@/features/transactions/month';
import { EarlierButton, MonthBar } from '@/features/transactions/MonthBar';
import { SearchField, useSearch } from '@/features/transactions/Search';
import { useFirstMonth, useTransactionFeed } from '@/features/transactions/queries';
import { monthLabel, monthOf } from '@/lib/month';
import { useRefresh } from '@/features/sync/useSync';
import { dayLabel, formatMoney, moneyLabel, toPence } from '@/lib/format';
import { makeStyles, useTheme } from '@/theme/theme';
import { font, fontSize, minTap, radius, space } from '@/theme/tokens';
import { Icon } from '@/components/Icon';

/** One savings bucket: progress, when it should be done, and the money logged in it. */
export default function BucketScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const buckets = useBuckets();
  const summary = useSavingsSummary();
  const refresh = useRefresh();
  const bucket = withProgress(buckets.data ?? [], summary.data ?? []).find((b) => b.id === id);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      testID="bucket-screen"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
      refreshControl={
        <RefreshControl
          refreshing={refresh.refreshing}
          onRefresh={refresh.onRefresh}
          tintColor={colors.accent}
          colors={[colors.accent]}
        />
      }>
      <Stack.Screen
        options={{
          title: bucket?.name ?? 'Savings',
          headerRight: () =>
            bucket ? (
              <Pressable
                onPress={() => router.push({ pathname: '/bucket-form', params: { id: bucket.id } })}
                accessibilityRole="button"
                accessibilityLabel={`Edit ${bucket.name}`}
                testID="bucket-edit"
                hitSlop={8}
                style={styles.edit}>
                <Text style={styles.editText}>Edit</Text>
              </Pressable>
            ) : null,
        }}
      />
      {buckets.isPending || summary.isPending ? (
        <ListSkeleton testID="bucket-loading" />
      ) : buckets.isError || summary.isError ? (
        <ErrorState
          message="Couldn't load this bucket."
          testID="bucket-error"
          onRetry={() => {
            buckets.refetch();
            summary.refetch();
          }}
        />
      ) : !bucket ? (
        <ErrorState message="This bucket no longer exists." testID="bucket-missing" />
      ) : (
        <Detail bucket={bucket} />
      )}
    </ScrollView>
  );
}

function Detail({ bucket }: { bucket: BucketWithProgress }) {
  const { colors, pocketColor } = useTheme();
  const styles = useStyles();
  const c = pocketColor(bucket.color);

  return (
    <>
      <View style={[styles.hero, { backgroundColor: c.bg }]} testID="bucket-hero">
        <Text style={styles.emoji} accessible={false}>
          {bucket.emoji ?? '•'}
        </Text>
        {bucket.archived_at && <StatusPill label="Archived" tone="warning" />}
        <Money
          pence={bucket.savedPence}
          size="display"
          style={{ color: c.fg }}
          accessibilitySuffix="saved"
          testID="bucket-saved"
        />
        <Text
          style={[styles.heroText, { color: c.fg }]}
          accessibilityLabel={`of ${moneyLabel(bucket.targetPence)}`}>
          of {formatMoney(bucket.targetPence)}
        </Text>
        <ProgressBar
          value={bucket.targetPence ? bucket.savedPence / bucket.targetPence : 0}
          label={`${bucket.name} saved`}
          color={c.fg}
          trackColor={colors.tileTrack}
        />
        <Text style={[styles.heroText, { color: c.fg }]} testID="bucket-projection">
          {projectionText(bucket)}
        </Text>
      </View>

      {bucket.linked_account_id ? (
        <Card style={styles.linked} testID="bucket-linked">
          {bucket.account && <BankLogo institution={bucket.account.institution} size={28} />}
          <Text style={styles.body}>
            {bucket.account
              ? `Follows ${bankName(bucket.account.institution)} · ${bucket.account.name}`
              : 'Follows a linked account'}
          </Text>
        </Card>
      ) : (
        !bucket.archived_at && (
          <View style={styles.buttons}>
            <Button
              label="Add money"
              testID="bucket-add"
              onPress={() =>
                router.push({ pathname: '/savings-entry', params: { bucket: bucket.id } })
              }
            />
            {bucket.savedPence > 0 && (
              <Button
                label="Take out"
                variant="secondary"
                testID="bucket-take"
                onPress={() =>
                  router.push({
                    pathname: '/savings-entry',
                    params: { bucket: bucket.id, out: '1' },
                  })
                }
              />
            )}
          </View>
        )
      )}
      {!bucket.linked_account_id && (
        <>
          <Activity bucketId={bucket.id} />
        </>
      )}
    </>
  );
}

/** What's gone in and out, a month at a time: logged by hand, and from transactions. */
function Activity({ bucketId }: { bucketId: string }) {
  const styles = useStyles();
  const now = monthOf(new Date());
  const scope = `bucket:${bucketId}`;
  const shown = useShownMonth(scope);
  useForgetMonth(scope);
  const entries = useSavingsEntries(bucketId);
  const firstMoved = useFirstMonth(bucketId);
  // Newest first, so the last is the oldest.
  const firstLogged = entries.data?.at(-1)?.entry_date.slice(0, 7) ?? null;
  const first = [firstMoved, firstLogged, now].filter((m) => m !== null).sort()[0];
  // A search looks through every month, and only at transactions: hand-logged entries have no name.
  const search = useSearch();
  const { month, earlier } = monthFilter(search.searching ? 'all' : shown, first);
  const feed = useTransactionFeed({
    search: search.query,
    accountId: null,
    pocketId: bucketId,
    month,
  });

  const any = firstMoved !== null || firstLogged !== null || !!feed.data?.pages[0]?.length;
  const logged = search.searching
    ? []
    : (entries.data ?? []).filter((e) => !month || e.entry_date.startsWith(month));
  const moved = feed.data?.pages.flat() ?? [];
  const settled = !entries.isPending && !feed.isPending;

  if (entries.isError || feed.isError)
    return (
      <ErrorState
        message="Couldn't load what's in here."
        onRetry={() => {
          entries.refetch();
          feed.refetch();
        }}
        testID="bucket-entries-error"
      />
    );
  if (!any && settled && !search.text)
    return (
      <Text style={styles.muted} testID="bucket-entries-empty">
        Nothing in here yet. This is a tracker: it doesn’t move any money between your accounts.
      </Text>
    );
  return (
    <>
      <SearchField
        value={search.text}
        onChangeText={search.setText}
        label="Search this bucket's transactions"
        testID="bucket-search"
      />
      <MonthBar
        scope={scope}
        month={shown}
        first={first}
        searching={search.searching}
        margin={false}
      />
      {!settled ? (
        <ListSkeleton rows={3} />
      ) : search.searching && moved.length === 0 ? (
        <Text style={styles.muted} testID="bucket-no-results">
          No matching transactions.
        </Text>
      ) : logged.length === 0 && moved.length === 0 ? (
        <Text style={styles.muted} testID="bucket-month-empty">
          Nothing in {month ? monthLabel(month) : 'here'}.
        </Text>
      ) : (
        <>
          {logged.length > 0 && <Entries entries={logged} />}
          {moved.length > 0 && <Moved feed={feed} />}
        </>
      )}
      {earlier && settled && !search.searching && <EarlierButton scope={scope} earlier={earlier} />}
    </>
  );
}

function Entries({ entries }: { entries: SavingsEntry[] }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const remove = useDeleteEntry();

  const confirmRemove = (e: SavingsEntry) =>
    Alert.alert('Delete this entry?', `${formatMoney(toPence(e.amount), 'GBP', 'always')}`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove.mutate(e.id) },
    ]);

  return (
    <Card style={styles.entries} testID="bucket-entries">
      {entries.map((e, i) => {
        const pence = toPence(e.amount);
        const day = dayLabel(e.entry_date);
        return (
          <View key={e.id} style={[styles.entry, i > 0 && styles.divider]}>
            <Text style={styles.entryDay}>{day}</Text>
            <Money pence={pence} signMode="always" />
            <Pressable
              onPress={() => confirmRemove(e)}
              disabled={remove.isPending}
              accessibilityRole="button"
              accessibilityLabel={`Delete ${moneyLabel(pence)} on ${day}`}
              testID={`entry-delete-${e.id}`}
              style={styles.entryDelete}>
              <Icon
                name={{ ios: 'xmark', android: 'close' }}
                tintColor={colors.textMuted}
                size={18}
              />
            </Pressable>
          </View>
        );
      })}
      {remove.isError && (
        <Text style={styles.error} accessibilityRole="alert">
          {bucketErrorMessage(remove.error)}
        </Text>
      )}
    </Card>
  );
}

/** Transactions the user put in this bucket. */
function Moved({ feed }: { feed: ReturnType<typeof useTransactionFeed> }) {
  const styles = useStyles();
  const rows = feed.data?.pages.flat() ?? [];
  return (
    <View style={styles.moved} testID="bucket-transactions">
      <Text style={styles.movedTitle} accessibilityRole="header">
        From your transactions
      </Text>
      <View style={styles.movedList}>
        {rows.map((tx) => (
          <TransactionRow
            key={tx.id}
            tx={tx}
            showAccount
            onPress={(id) => router.push({ pathname: '/transaction/[id]', params: { id } })}
          />
        ))}
      </View>
      {feed.hasNextPage && (
        <Button
          label="Show more"
          variant="secondary"
          loading={feed.isFetchingNextPage}
          onPress={() => feed.fetchNextPage()}
          testID="bucket-more"
        />
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  edit: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  editText: { fontFamily: font.semibold, fontSize: fontSize.body, color: colors.accent },
  hero: { borderRadius: radius.tile, padding: space.xl, gap: space.sm },
  emoji: { fontFamily: font.regular, fontSize: 36 },
  heroText: { fontFamily: font.semibold, fontSize: fontSize.body },
  linked: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  body: { fontFamily: font.regular, flex: 1, fontSize: fontSize.body, color: colors.text },
  muted: {
    fontFamily: font.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
    lineHeight: 22,
  },
  buttons: { gap: space.sm },
  entries: { paddingVertical: space.xs },
  entry: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.sm,
    minHeight: minTap + 8,
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  entryDay: { fontFamily: font.regular, flexGrow: 1, fontSize: fontSize.body, color: colors.text },
  entryDelete: {
    minWidth: minTap,
    minHeight: minTap,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moved: { gap: space.sm },
  movedTitle: { fontFamily: font.display, fontSize: fontSize.title, color: colors.text },
  movedList: { borderRadius: radius.card, overflow: 'hidden' },
  error: { fontFamily: font.regular, fontSize: fontSize.body, color: colors.overBudget },
}));
