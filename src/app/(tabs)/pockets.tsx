import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { PocketGrid } from '@/components/PocketGrid';
import { SavingsCard } from '@/components/SavingsCard';
import { ScreenTitle, SyncNotice } from '@/components/Screen';
import { Card, EmptyState, ErrorState, ListSkeleton } from '@/components/ui';
import { useCurrentPeriod, usePocketSummary } from '@/features/home/queries';
import { moved, type Pocket, pocketErrorMessage, withSpend } from '@/features/pockets/model';
import { useArchivePocket, usePockets, useReorderPockets } from '@/features/pockets/queries';
import { bucketErrorMessage, withProgress } from '@/features/savings/model';
import { useBuckets, useSavingsSummary } from '@/features/savings/queries';
import { useRefresh } from '@/features/sync/useSync';
import { daysLeftInPeriod } from '@/lib/format';
import { hapticTick } from '@/lib/haptics';
import { makeStyles, useTheme } from '@/theme/theme';
import { font, fontSize, minTap, radius, space } from '@/theme/tokens';
import { Icon, type IconName } from '@/components/Icon';

const openPocket = (id: string) => router.push({ pathname: '/pocket/[id]', params: { id } });
const newPocket = () => router.push('/pocket-form');
const openBucket = (id: string) => router.push({ pathname: '/bucket/[id]', params: { id } });
const newBucket = () => router.push('/bucket-form');

export default function PocketsScreen() {
  const { colors } = useTheme();
  const styles = useStyles();

  const pockets = usePockets();
  const period = useCurrentPeriod();
  const summary = usePocketSummary(period.data);
  const refresh = useRefresh();
  const [reordering, setReordering] = useState(false);

  const loading = pockets.isPending || period.isPending || (!!period.data && summary.isPending);
  const failed = pockets.isError || period.isError || summary.isError;
  const live = (pockets.data ?? []).filter((p) => !p.archived_at);
  const own = live.filter((p) => !p.is_system);
  const buckets = useBuckets();
  const archived = [...(pockets.data ?? []), ...(buckets.data ?? [])].filter((p) => p.archived_at);
  const days = period.data ? daysLeftInPeriod(period.data.period_end) : null;

  return (
    <SafeAreaView style={styles.safe} edges={['top']} testID="pockets-screen">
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
        <ScreenTitle
          title="Pockets"
          right={
            <IconButton
              label="New pocket"
              testID="pockets-new"
              name={{ ios: 'plus', android: 'add' }}
              onPress={newPocket}
            />
          }
        />
        <SyncNotice message={refresh.message} onDismiss={refresh.dismiss} />

        {loading ? (
          <ListSkeleton rows={5} testID="pockets-loading" />
        ) : failed ? (
          <View style={styles.pad}>
            <ErrorState
              message="Couldn't load your pockets."
              testID="pockets-error"
              onRetry={() => {
                pockets.refetch();
                period.refetch();
                summary.refetch();
              }}
            />
          </View>
        ) : (
          <>
            <View style={styles.bar}>
              <Text style={styles.muted}>
                {days} {days === 1 ? 'day' : 'days'} left
              </Text>
              {own.length > 1 && (
                <Pressable
                  onPress={() => setReordering((v) => !v)}
                  accessibilityRole="button"
                  testID="pockets-reorder"
                  style={styles.link}>
                  <Text style={styles.linkText}>{reordering ? 'Done' : 'Reorder'}</Text>
                </Pressable>
              )}
            </View>

            {reordering && own.length > 1 ? (
              <Reorder pockets={own} />
            ) : (
              <PocketGrid pockets={withSpend(live, summary.data ?? [])} onPress={openPocket} />
            )}

            {own.length === 0 && (
              <View style={styles.pad}>
                <EmptyState
                  testID="pockets-empty"
                  title="Make your first pocket"
                  body="Food, rent, going out: give each a pocket and a monthly budget, then move your spending into it."
                  action={{ label: 'New pocket', onPress: newPocket, testID: 'pockets-empty-new' }}
                />
              </View>
            )}

            {!reordering && <Savings />}
            {archived.length > 0 && !reordering && <Archived pockets={archived} />}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Arrows rather than dragging, so it works with a screen reader and at any text size. */
function Reorder({ pockets }: { pockets: Pocket[] }) {
  const styles = useStyles();

  const reorder = useReorderPockets();
  const ids = pockets.map((p) => p.id);
  const move = (i: number, by: -1 | 1) => {
    hapticTick();
    reorder.mutate(moved(ids, i, by));
  };
  return (
    <View style={styles.pad}>
      <Card style={styles.list}>
        {pockets.map((p, i) => (
          <View key={p.id} style={[styles.row, i > 0 && styles.divider]}>
            <Text style={styles.rowName}>
              {p.emoji ? `${p.emoji} ` : ''}
              {p.name}
            </Text>
            <IconButton
              label={`Move ${p.name} up`}
              testID={`pocket-up-${p.id}`}
              name={{ ios: 'chevron.up', android: 'keyboard_arrow_up' }}
              disabled={i === 0}
              onPress={() => move(i, -1)}
            />
            <IconButton
              label={`Move ${p.name} down`}
              testID={`pocket-down-${p.id}`}
              name={{ ios: 'chevron.down', android: 'keyboard_arrow_down' }}
              disabled={i === pockets.length - 1}
              onPress={() => move(i, 1)}
            />
          </View>
        ))}
      </Card>
      {reorder.isError && (
        <Text style={styles.error} accessibilityRole="alert">
          {pocketErrorMessage(reorder.error)}
        </Text>
      )}
    </View>
  );
}

/** Savings buckets in their own section, below the spending pockets. */
function Savings() {
  const styles = useStyles();
  const buckets = useBuckets();
  const summary = useSavingsSummary();
  const live = (buckets.data ?? []).filter((b) => !b.archived_at);

  return (
    <View style={styles.savings} testID="pockets-savings">
      <View style={styles.savingsHead}>
        <Text style={styles.savingsTitle} accessibilityRole="header">
          Savings
        </Text>
        <Pressable
          onPress={newBucket}
          accessibilityRole="button"
          accessibilityLabel="New savings bucket"
          testID="buckets-new"
          style={styles.link}>
          <Text style={styles.linkText}>New bucket</Text>
        </Pressable>
      </View>
      {buckets.isPending || summary.isPending ? (
        <ListSkeleton rows={2} />
      ) : buckets.isError || summary.isError ? (
        <ErrorState
          message="Couldn't load your savings."
          testID="buckets-error"
          onRetry={() => {
            buckets.refetch();
            summary.refetch();
          }}
        />
      ) : live.length === 0 ? (
        <Text style={styles.muted} testID="buckets-empty">
          Saving for something? Make a bucket with a target and watch it fill up.
        </Text>
      ) : (
        withProgress(live, summary.data).map((b) => (
          <SavingsCard key={b.id} bucket={b} onPress={openBucket} />
        ))
      )}
    </View>
  );
}

function Archived({ pockets }: { pockets: Pick<Pocket, 'id' | 'name' | 'emoji'>[] }) {
  const styles = useStyles();

  const archive = useArchivePocket();
  return (
    <View style={styles.pad} testID="pockets-archived">
      <Text style={styles.sectionTitle} accessibilityRole="header">
        Archived
      </Text>
      <Card style={styles.list}>
        {pockets.map((p, i) => (
          <View key={p.id} style={[styles.row, i > 0 && styles.divider]}>
            <Text style={styles.rowName}>
              {p.emoji ? `${p.emoji} ` : ''}
              {p.name}
            </Text>
            <Button
              label="Restore"
              variant="secondary"
              testID={`pocket-restore-${p.id}`}
              loading={archive.isPending && archive.variables.id === p.id}
              onPress={() => archive.mutate({ id: p.id, archived: false })}
            />
          </View>
        ))}
      </Card>
      {archive.isError && (
        <Text style={styles.error} accessibilityRole="alert">
          {bucketErrorMessage(archive.error)}
        </Text>
      )}
    </View>
  );
}

function IconButton({
  label,
  name,
  onPress,
  disabled,
  testID,
}: {
  label: string;
  name: IconName;
  onPress: () => void;
  disabled?: boolean;
  testID: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      testID={testID}
      style={[styles.icon, disabled && styles.disabled]}>
      <Icon name={name} tintColor={colors.accent} size={22} />
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: space.xxl, gap: space.md },
  pad: { paddingHorizontal: space.lg },
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    minHeight: minTap,
  },
  muted: {
    fontFamily: font.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
    lineHeight: 22,
  },
  link: { minHeight: minTap, justifyContent: 'center' },
  linkText: { fontFamily: font.semibold, fontSize: fontSize.body, color: colors.accent },
  list: { paddingVertical: 0 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.sm,
    minHeight: minTap + 12,
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowName: { fontFamily: font.semibold, flex: 1, fontSize: fontSize.body, color: colors.text },
  icon: {
    minWidth: minTap,
    minHeight: minTap,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  disabled: { opacity: 0.3 },
  savings: { gap: space.md, paddingHorizontal: space.lg, marginTop: space.md },
  savingsHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  savingsTitle: { fontFamily: font.display, fontSize: fontSize.title, color: colors.text },
  sectionTitle: {
    fontFamily: font.display,
    fontSize: fontSize.title,
    color: colors.text,
    marginTop: space.lg,
    marginBottom: space.sm,
  },
  error: {
    fontFamily: font.regular,
    fontSize: fontSize.body,
    color: colors.overBudget,
    marginTop: space.sm,
  },
}));
