import { router } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { PocketGrid } from '@/components/PocketGrid';
import { ScreenTitle, SyncNotice } from '@/components/Screen';
import { Card, EmptyState, ErrorState, ListSkeleton } from '@/components/ui';
import { useCurrentPeriod, usePocketSummary } from '@/features/home/queries';
import { moved, type Pocket, pocketErrorMessage, withSpend } from '@/features/pockets/model';
import { useArchivePocket, usePockets, useReorderPockets } from '@/features/pockets/queries';
import { useConfigStatus, useRefresh } from '@/features/sync/useSync';
import { daysLeftInPeriod } from '@/lib/format';
import { colors, fontSize, minTap, radius, space } from '@/theme/tokens';

const openPocket = (id: string) => router.push({ pathname: '/pocket/[id]', params: { id } });
const newPocket = () => router.push('/pocket-form');

export default function PocketsScreen() {
  const pockets = usePockets();
  const period = useCurrentPeriod();
  const summary = usePocketSummary(period.data);
  const config = useConfigStatus();
  const refresh = useRefresh();
  const [reordering, setReordering] = useState(false);

  const loading = pockets.isPending || period.isPending || (!!period.data && summary.isPending);
  const failed = pockets.isError || period.isError || summary.isError;
  const live = (pockets.data ?? []).filter((p) => !p.archived_at);
  const own = live.filter((p) => !p.is_system);
  const archived = (pockets.data ?? []).filter((p) => p.archived_at);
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

            {config.data && !config.data.aiCategorisation && own.length > 0 && (
              <Text style={[styles.muted, styles.pad]} testID="pockets-ai-off">
                AI sorting is off. New spending goes to Other, unless you’ve chosen a pocket for
                that merchant every time.
              </Text>
            )}

            {archived.length > 0 && !reordering && <Archived pockets={archived} />}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Arrows rather than dragging, so it works with a screen reader and at any text size. */
function Reorder({ pockets }: { pockets: Pocket[] }) {
  const reorder = useReorderPockets();
  const ids = pockets.map((p) => p.id);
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
              onPress={() => reorder.mutate(moved(ids, i, -1))}
            />
            <IconButton
              label={`Move ${p.name} down`}
              testID={`pocket-down-${p.id}`}
              name={{ ios: 'chevron.down', android: 'keyboard_arrow_down' }}
              disabled={i === pockets.length - 1}
              onPress={() => reorder.mutate(moved(ids, i, 1))}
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

function Archived({ pockets }: { pockets: Pocket[] }) {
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
          {pocketErrorMessage(archive.error)}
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
  name: SymbolViewProps['name'];
  onPress: () => void;
  disabled?: boolean;
  testID: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      testID={testID}
      style={[styles.icon, disabled && styles.disabled]}>
      <SymbolView name={name} tintColor={colors.accent} size={22} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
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
  muted: { fontSize: fontSize.body, color: colors.textMuted, lineHeight: 22 },
  link: { minHeight: minTap, justifyContent: 'center' },
  linkText: { fontSize: fontSize.body, color: colors.accent, fontWeight: '600' },
  list: { paddingVertical: 0 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.sm,
    minHeight: minTap + 12,
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowName: { flex: 1, fontSize: fontSize.body, fontWeight: '600', color: colors.text },
  icon: {
    minWidth: minTap,
    minHeight: minTap,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  disabled: { opacity: 0.3 },
  sectionTitle: {
    fontSize: fontSize.title,
    fontWeight: '700',
    color: colors.text,
    marginTop: space.lg,
    marginBottom: space.sm,
  },
  error: { fontSize: fontSize.body, color: colors.overBudget, marginTop: space.sm },
});
