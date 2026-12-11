import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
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
import { displayName, kindLabel, sourceLabel, tidy } from '@/features/transactions/model';
import { useTransaction } from '@/features/transactions/queries';
import { longDate, toPence } from '@/lib/format';
import { hapticSuccess } from '@/lib/haptics';
import { makeStyles, useTheme } from '@/theme/theme';
import { fontSize, maxFontScale, minTap, radius, space } from '@/theme/tokens';

/** Transaction sheet: everything about one transaction, and moving it to another pocket. */
export default function TransactionSheet() {
  const { colors } = useTheme();
  const styles = useStyles();

  const { id } = useLocalSearchParams<{ id: string }>();
  const tx = useTransaction(id);
  const scroll = useRef<ScrollView>(null);
  const [moving, setMoving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [moving]);

  return (
    <ScrollView
      ref={scroll}
      style={styles.sheet}
      contentContainerStyle={styles.content}
      testID="transaction-sheet"
      accessibilityViewIsModal>
      <View style={styles.closeRow}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Close"
          testID="transaction-close"
          style={styles.close}>
          <SymbolView name={{ ios: 'xmark', android: 'close' }} tintColor={colors.text} size={20} />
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
          {moving && tx.data.kind === 'spend' ? (
            <Move
              tx={tx.data}
              onCancel={() => setMoving(false)}
              onMoved={(text) => {
                setMessage(text);
                setMoving(false);
              }}
            />
          ) : (
            <Detail
              tx={tx.data}
              onMove={() => {
                setMessage(null);
                setMoving(true);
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

  return (
    <MoveToPocket
      pockets={live}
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
      onNewPocket={() => router.push('/pocket-form')}
      onCancel={onCancel}
      onMove={({ everyTime, includePast }) => {
        const target = live.find((p) => p.id === targetId);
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

function Detail({ tx, onMove }: { tx: Tx; onMove: () => void }) {
  const { pocketColor } = useTheme();
  const styles = useStyles();

  const name = displayName(tx);
  const pence = toPence(tx.amount);
  const moneyIn = pence > 0;
  const pocket = tx.kind === 'spend' ? tx.pocket : null;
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
          size="heading"
          signMode={moneyIn ? 'always' : 'never'}
          testID="transaction-amount"
          accessibilitySuffix={moneyIn ? 'received' : tx.kind === 'spend' ? 'spent' : 'sent'}
        />
        {tx.is_pending && (
          <StatusPill label="Pending" tone="warning" testID="transaction-pending" />
        )}
      </View>

      {tx.kind === 'spend' && (
        <Button
          label={pocket ? `Move from ${pocket.name}` : 'Move to a pocket'}
          onPress={onMove}
          testID="transaction-move"
        />
      )}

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
        {tx.kind === 'spend' ? (
          <>
            <Field label="Pocket" testID="transaction-pocket">
              {pocket ? (
                <View style={[styles.chip, { backgroundColor: pocketColor(pocket.color).bg }]}>
                  <Text style={[styles.chipText, { color: pocketColor(pocket.color).fg }]}>
                    {pocket.emoji ? `${pocket.emoji} ` : ''}
                    {pocket.name}
                  </Text>
                </View>
              ) : (
                <Text style={styles.value}>Not in a pocket yet</Text>
              )}
            </Field>
            <Field label="Sorted" value={sourceLabel[tx.category_source]} />
          </>
        ) : (
          <Field
            label="Pocket"
            value={
              tx.kind === 'transfer'
                ? 'Transfers between your accounts aren’t counted as spending'
                : 'Only spending goes into pockets'
            }
          />
        )}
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
  content: { padding: space.lg, paddingBottom: space.xxl },
  closeRow: { alignItems: 'flex-end' },
  message: {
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
  hero: { alignItems: 'center', gap: space.sm },
  name: { fontSize: fontSize.title, fontWeight: '700', color: colors.text, textAlign: 'center' },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, paddingHorizontal: space.lg },
  field: { paddingVertical: space.md, gap: space.xs },
  fieldDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  label: { fontSize: fontSize.caption, color: colors.textMuted, fontWeight: '600' },
  value: { fontSize: fontSize.body, color: colors.text, flexShrink: 1 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  chip: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  chipText: { fontSize: fontSize.body, fontWeight: '600' },
}));
