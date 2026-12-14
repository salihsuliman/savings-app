import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BankLogo } from '@/components/BankLogo';
import { Button } from '@/components/Button';
import { MerchantLogo } from '@/components/MerchantLogo';
import { Money } from '@/components/Money';
import { ErrorState, ListSkeleton, StatusPill } from '@/components/ui';
import { bankName } from '@/features/accounts/banks';
import { movedMessage, pocketErrorMessage, ruleName } from '@/features/pockets/model';
import { MoveToPocket } from '@/features/pockets/MoveToPocket';
import { useMerchantMatchCount, useMoveTransaction, usePockets } from '@/features/pockets/queries';
import { useBuckets } from '@/features/savings/queries';
import { RenamePanel } from '@/features/transactions/RenamePanel';
import { useRenameMatchCount, useRenameTransaction } from '@/features/transactions/rename';
import {
  bankDisplayName,
  displayName,
  kindLabel,
  sourceLabel,
  tidy,
} from '@/features/transactions/model';
import {
  useHideMatchCount,
  useHideTransaction,
  useUnhideTransaction,
} from '@/features/transactions/hide';
import { HidePanel, ShowPanel } from '@/features/transactions/HidePanel';
import { useTransaction } from '@/features/transactions/queries';
import { longDate, toPence } from '@/lib/format';
import { hapticSuccess } from '@/lib/haptics';
import { makeStyles, useTheme } from '@/theme/theme';
import { font, fontSize, layout, maxFontScale, minTap, radius, space } from '@/theme/tokens';
import { Icon } from '@/components/Icon';

/** Transaction sheet: everything about one transaction, and moving it to another pocket. */
export default function TransactionSheet() {
  const { colors } = useTheme();
  const styles = useStyles();

  const { id } = useLocalSearchParams<{ id: string }>();
  const tx = useTransaction(id);
  const scroll = useRef<ScrollView>(null);
  const [mode, setMode] = useState<'detail' | 'move' | 'rename' | 'hide' | 'show'>('detail');
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [mode]);

  return (
    <ScrollView
      ref={scroll}
      style={styles.sheet}
      contentContainerStyle={styles.content}
      testID="transaction-sheet"
      // So the first tap on Save saves, rather than only closing the keyboard.
      keyboardShouldPersistTaps="handled"
      accessibilityViewIsModal>
      <View style={styles.closeRow}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Close"
          testID="transaction-close"
          style={styles.close}>
          <Icon name={{ ios: 'xmark', android: 'close' }} tintColor={colors.text} size={20} />
        </Pressable>
      </View>

      {tx.isPending ? (
        <ListSkeleton rows={4} testID="transaction-loading" />
      ) : tx.isError ? (
        <ErrorState
          message="Couldn't load this transaction."
          onRetry={() => tx.refetch()}
          testID="transaction-error"
        />
      ) : !tx.data ? (
        <ErrorState
          message="This transaction no longer exists. It may have been a pending payment that has now cleared."
          testID="transaction-missing"
        />
      ) : (
        <>
          {message && (
            <Text
              style={styles.message}
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              testID="transaction-moved">
              {message}
            </Text>
          )}
          {mode === 'move' ? (
            <Move
              tx={tx.data}
              onCancel={() => setMode('detail')}
              onMoved={(text) => {
                setMessage(text);
                setMode('detail');
              }}
            />
          ) : mode === 'rename' ? (
            <Rename
              tx={tx.data}
              onCancel={() => setMode('detail')}
              onRenamed={(text) => {
                setMessage(text);
                setMode('detail');
              }}
            />
          ) : mode === 'hide' ? (
            <Hide tx={tx.data} onCancel={() => setMode('detail')} />
          ) : mode === 'show' ? (
            <Show
              tx={tx.data}
              onCancel={() => setMode('detail')}
              onShown={(text) => {
                setMessage(text);
                setMode('detail');
              }}
            />
          ) : (
            <Detail
              tx={tx.data}
              onAction={(next) => {
                setMessage(null);
                setMode(next);
              }}
            />
          )}
        </>
      )}
    </ScrollView>
  );
}

type Tx = NonNullable<ReturnType<typeof useTransaction>['data']>;

function Move({
  tx,
  onCancel,
  onMoved,
}: {
  tx: Tx;
  onCancel: () => void;
  onMoved: (message: string) => void;
}) {
  const [targetId, setTargetId] = useState<string | null>(null);
  const pockets = usePockets();
  const allBuckets = useBuckets();
  const matches = useMerchantMatchCount(tx.id, targetId);
  const move = useMoveTransaction();
  // Name the merchant the way the rule matches it: "Paypal", not "Paypal *Spotify".
  const merchant = tx.merchant_key ? ruleName(tx.merchant_key) : null;

  if (pockets.isPending) return <ListSkeleton rows={4} />;
  if (pockets.isError)
    return (
      <ErrorState
        message="Couldn't load your pockets."
        onRetry={() => pockets.refetch()}
        testID="move-load-error"
      />
    );
  const live = pockets.data.filter((p) => !p.archived_at);
  // One that follows an account's balance already counts what goes into it.
  const buckets = (allBuckets.data ?? []).filter((b) => !b.archived_at && !b.linked_account_id);

  return (
    <MoveToPocket
      pockets={live}
      buckets={buckets}
      currentId={tx.pocket?.id ?? null}
      merchant={merchant}
      targetId={targetId}
      onTarget={(next) => {
        move.reset();
        setTargetId(next);
      }}
      pastCount={matches.data ?? 0}
      saving={move.isPending}
      error={move.isError ? pocketErrorMessage(move.error) : null}
      onRemove={
        tx.kind !== 'spend' && tx.pocket
          ? () =>
              move.mutate(
                { transactionId: tx.id, pocketId: null, everyTime: false, includePast: false },
                {
                  onSuccess: () => {
                    hapticSuccess();
                    onMoved('Taken out of its pocket.');
                  },
                },
              )
          : undefined
      }
      onNewPocket={() => router.push('/pocket-form')}
      onCancel={onCancel}
      onMove={({ everyTime, includePast }) => {
        const target = [...live, ...buckets].find((p) => p.id === targetId);
        if (!target) return;
        move.mutate(
          { transactionId: tx.id, pocketId: target.id, everyTime, includePast },
          {
            onSuccess: (n) => {
              hapticSuccess();
              onMoved(movedMessage(target.name, merchant, everyTime, n));
            },
          },
        );
      }}
    />
  );
}

function Hide({ tx, onCancel }: { tx: Tx; onCancel: () => void }) {
  const matches = useHideMatchCount(tx.id);
  const hide = useHideTransaction();
  // The panel sets its switch once, so wait until the count is known.
  if (matches.isPending) return <ListSkeleton rows={3} />;
  return (
    <HidePanel
      merchant={tx.merchant_key ? ruleName(tx.merchant_key) : null}
      pastCount={matches.data ?? 0}
      // Old moves between accounts are clutter too. Old spending changes past totals, so ask.
      pastByDefault={tx.kind === 'transfer'}
      saving={hide.isPending}
      error={hide.isError ? pocketErrorMessage(hide.error) : null}
      onCancel={onCancel}
      onHide={(choice) =>
        hide.mutate(
          { id: tx.id, ...choice },
          {
            onSuccess: () => {
              hapticSuccess();
              router.back();
            },
          },
        )
      }
    />
  );
}

function Rename({
  tx,
  onCancel,
  onRenamed,
}: {
  tx: Tx;
  onCancel: () => void;
  onRenamed: (message: string) => void;
}) {
  const matches = useRenameMatchCount(tx.id);
  const rename = useRenameTransaction();
  if (matches.isPending) return <ListSkeleton rows={3} />;
  return (
    <RenamePanel
      current={displayName(tx)}
      bankName={tx.display_name ? bankDisplayName(tx) : null}
      merchant={tx.merchant_key ? ruleName(tx.merchant_key) : null}
      pastCount={matches.data ?? 0}
      saving={rename.isPending}
      error={rename.isError ? 'Couldn’t save that. Check your connection and try again.' : null}
      onCancel={onCancel}
      onSave={(choice) =>
        rename.mutate(
          { id: tx.id, ...choice },
          {
            onSuccess: (n) => {
              hapticSuccess();
              const what = choice.name ? `Renamed to ${choice.name}.` : 'Back to the bank’s name.';
              onRenamed(n > 0 ? `${what} ${n} more changed too.` : what);
            },
          },
        )
      }
    />
  );
}

function Show({
  tx,
  onCancel,
  onShown,
}: {
  tx: Tx;
  onCancel: () => void;
  onShown: (message: string) => void;
}) {
  const show = useUnhideTransaction();
  return (
    <ShowPanel
      merchant={tx.merchant_key ? ruleName(tx.merchant_key) : null}
      saving={show.isPending}
      error={show.isError ? pocketErrorMessage(show.error) : null}
      onCancel={onCancel}
      onShow={(all) =>
        show.mutate(
          { id: tx.id, all },
          {
            onSuccess: (n) => {
              hapticSuccess();
              onShown(n > 0 ? `Showing again, with ${n} more like it.` : 'Showing again.');
            },
          },
        )
      }
    />
  );
}

function Detail({
  tx,
  onAction,
}: {
  tx: Tx;
  onAction: (action: 'move' | 'rename' | 'hide' | 'show') => void;
}) {
  const { pocketColor } = useTheme();
  const styles = useStyles();

  const name = displayName(tx);
  const pence = toPence(tx.amount);
  const moneyIn = pence > 0;
  const pocket = tx.pocket;
  const raw = tx.description ? tidy(tx.description) : null;

  return (
    <View style={styles.detail}>
      <View style={styles.hero}>
        <MerchantLogo name={name} size={56} />
        <Text
          style={styles.name}
          accessibilityRole="header"
          maxFontSizeMultiplier={maxFontScale.heading}
          testID="transaction-name">
          {name}
        </Text>
        <Money
          pence={pence}
          currency={tx.currency}
          size="display"
          signMode={moneyIn ? 'always' : 'never'}
          testID="transaction-amount"
          accessibilitySuffix={moneyIn ? 'received' : tx.kind === 'spend' ? 'spent' : 'sent'}
        />
        {tx.hidden && <StatusPill label="Hidden" tone="warning" testID="transaction-hidden" />}
        {tx.is_pending && (
          <StatusPill label="Pending" tone="warning" testID="transaction-pending" />
        )}
      </View>

      <View style={styles.actions}>
        <Button
          label={pocket ? `Move from ${pocket.name}` : 'Move to a pocket'}
          onPress={() => onAction('move')}
          testID="transaction-move"
        />
        <View style={styles.pair}>
          <View style={styles.half}>
            <Button
              label="Rename"
              variant="secondary"
              onPress={() => onAction('rename')}
              testID="transaction-rename"
            />
          </View>
          <View style={styles.half}>
            <Button
              label={tx.hidden ? 'Show again' : 'Hide'}
              variant="secondary"
              onPress={() => onAction(tx.hidden ? 'show' : 'hide')}
              testID={tx.hidden ? 'transaction-show' : 'transaction-hide'}
            />
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <Field label="Date" value={longDate(tx.booking_date)} />
        {tx.account && (
          <Field label="Account">
            <View style={styles.inline}>
              <BankLogo institution={tx.account.institution} size={24} />
              <Text style={styles.value}>
                {bankName(tx.account.institution)} · {tx.account.name}
              </Text>
            </View>
          </Field>
        )}
        <Field label="Type" value={kindLabel[tx.kind]} />
        <Field label="Pocket" testID="transaction-pocket">
          {pocket ? (
            <View style={[styles.chip, { backgroundColor: pocketColor(pocket.color).bg }]}>
              <Text style={[styles.chipText, { color: pocketColor(pocket.color).fg }]}>
                {pocket.emoji ? `${pocket.emoji} ` : ''}
                {pocket.name}
              </Text>
            </View>
          ) : (
            <Text style={styles.value}>
              {tx.kind === 'transfer'
                ? 'None. Moves between your accounts only count if you put them in one.'
                : 'None'}
            </Text>
          )}
        </Field>
        {pocket && <Field label="Sorted" value={sourceLabel[tx.category_source]} />}
        {tx.display_name && <Field label="Bank’s name" value={bankDisplayName(tx)} />}
        {raw && raw !== name && <Field label="Bank description" value={raw} />}
        {tx.counterparty && tidy(tx.counterparty) !== name && (
          <Field label="Paid to / from" value={tidy(tx.counterparty)} />
        )}
        {tx.endute_category && <Field label="Bank category" value={tx.endute_category} last />}
      </View>
    </View>
  );
}

function Field({
  label,
  value,
  children,
  last,
  testID,
}: {
  label: string;
  value?: string;
  children?: React.ReactNode;
  last?: boolean;
  testID?: string;
}) {
  const styles = useStyles();

  return (
    <View
      style={[styles.field, !last && styles.fieldDivider]}
      accessible
      accessibilityLabel={value ? `${label}: ${value}` : undefined}
      testID={testID}>
      <Text style={styles.label}>{label}</Text>
      {children ?? <Text style={styles.value}>{value}</Text>}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  sheet: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.gutter, paddingTop: space.lg, paddingBottom: space.xxl },
  closeRow: { alignItems: 'flex-end' },
  actions: { gap: space.sm },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  half: { flexGrow: 1, flexBasis: 140 },
  message: {
    fontFamily: font.regular,
    fontSize: fontSize.body,
    color: colors.moneyIn,
    backgroundColor: colors.successSoft,
    borderRadius: radius.row,
    overflow: 'hidden',
    padding: space.md,
    marginVertical: space.md,
  },
  close: {
    minWidth: minTap,
    minHeight: minTap,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  detail: { gap: space.xl },
  hero: { alignItems: 'center', gap: space.sm, paddingVertical: space.md },
  name: {
    fontFamily: font.display,
    fontSize: fontSize.title,
    letterSpacing: -0.3,
    color: colors.text,
    textAlign: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    paddingHorizontal: space.lg,
    boxShadow: colors.cardShadow,
  },
  field: { paddingVertical: space.md, gap: space.xs },
  fieldDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  label: { fontFamily: font.medium, fontSize: fontSize.caption, color: colors.textMuted },
  value: { fontFamily: font.regular, fontSize: fontSize.body, color: colors.text, flexShrink: 1 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  chip: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  chipText: { fontFamily: font.medium, fontSize: fontSize.body },
}));
