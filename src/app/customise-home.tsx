import { StyleSheet, Text, View } from 'react-native';

import { BankLogo } from '@/components/BankLogo';
import { FormError, FormScreen } from '@/components/form';
import { SwitchRow } from '@/components/SwitchRow';
import { Card, ErrorState, ListSkeleton } from '@/components/ui';
import { bankName } from '@/features/accounts/banks';
import { useAccountOverview, useSetAccountDisplay } from '@/features/accounts/queries';
import { HOME_SECTIONS, setSectionShown, useShownSections } from '@/features/home/sections';
import { usePockets, useSetPocketInTotal } from '@/features/pockets/queries';
import { makeStyles, useTheme } from '@/theme/theme';
import { font, fontSize, maxFontScale, space } from '@/theme/tokens';

/** Choose what Home shows: which cards, what counts as spent, and which sections. */
export default function CustomiseHome() {
  return (
    <FormScreen title="Customise Home" testID="customise-home">
      <Cards />
      <Spending />
      <Sections />
    </FormScreen>
  );
}

function Cards() {
  const styles = useStyles();
  const accounts = useAccountOverview();
  const set = useSetAccountDisplay();

  return (
    <Group
      title="Cards"
      note="Hidden cards are left out of Total balance. What you spend on them still counts.">
      {accounts.isPending ? (
        <ListSkeleton rows={3} />
      ) : accounts.isError ? (
        <ErrorState
          message="Couldn't load your accounts."
          onRetry={() => accounts.refetch()}
          testID="customise-accounts-error"
        />
      ) : (
        <Card style={styles.card}>
          {accounts.data.map((a, i) => {
            const name = `${bankName(a.institution)} ${a.name}`;
            return (
              <View key={a.id} style={[styles.item, i > 0 && styles.divider]}>
                <SwitchRow
                  label={a.name}
                  detail={bankName(a.institution)}
                  accessibilityLabel={`Show ${name} on Home`}
                  leading={<BankLogo institution={a.institution} size={32} />}
                  value={!a.is_hidden}
                  onChange={(show) => set.mutate({ id: a.id, is_hidden: !show })}
                  testID={`customise-card-${a.id}`}
                />
                {!a.is_hidden && (
                  <SwitchRow
                    label="Show amount"
                    accessibilityLabel={`Show the amount on ${name}`}
                    value={!a.hide_amount}
                    onChange={(show) => set.mutate({ id: a.id, hide_amount: !show })}
                    testID={`customise-amount-${a.id}`}
                  />
                )}
              </View>
            );
          })}
        </Card>
      )}
      {set.isError && <FormError>Couldn’t save that. Check your connection.</FormError>}
    </Group>
  );
}

function Spending() {
  const { pocketColor } = useTheme();
  const styles = useStyles();
  const pockets = usePockets();
  const set = useSetPocketInTotal();
  const live = pockets.data?.filter((p) => !p.archived_at) ?? [];
  if (live.length === 0) return null;

  return (
    <Group
      title="Counts as spent"
      note="Switch a pocket off to leave it out of what you’ve spent and what’s left. Savings buckets never count.">
      <Card style={styles.card}>
        {live.map((p, i) => (
          <View key={p.id} style={[styles.item, i > 0 && styles.divider]}>
            <SwitchRow
              label={p.name}
              accessibilityLabel={`Count ${p.name} as spent`}
              leading={
                <View style={[styles.emoji, { backgroundColor: pocketColor(p.color).bg }]}>
                  <Text allowFontScaling={false} style={styles.emojiText} accessible={false}>
                    {p.emoji ?? '•'}
                  </Text>
                </View>
              }
              value={p.in_total}
              onChange={(inTotal) => set.mutate({ id: p.id, inTotal })}
              testID={`customise-pocket-${p.id}`}
            />
          </View>
        ))}
      </Card>
      {set.isError && <FormError>Couldn’t save that. Check your connection.</FormError>}
    </Group>
  );
}

function Sections() {
  const styles = useStyles();
  const shown = useShownSections();
  return (
    <Group title="Sections">
      <Card style={styles.card}>
        {HOME_SECTIONS.map((s, i) => (
          <View key={s.id} style={[styles.item, i > 0 && styles.divider]}>
            <SwitchRow
              label={s.label}
              accessibilityLabel={`Show ${s.label}`}
              value={shown(s.id)}
              onChange={(show) => setSectionShown(s.id, show)}
              testID={`customise-section-${s.id}`}
            />
          </View>
        ))}
      </Card>
    </Group>
  );
}

function Group({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  return (
    <View style={styles.group}>
      <Text
        style={styles.title}
        accessibilityRole="header"
        maxFontSizeMultiplier={maxFontScale.heading}>
        {title}
      </Text>
      {children}
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  group: { gap: space.sm },
  title: { fontFamily: font.display, fontSize: fontSize.title, color: colors.text },
  note: { fontFamily: font.regular, fontSize: fontSize.caption, color: colors.textMuted },
  card: { paddingVertical: space.xs },
  item: { paddingVertical: space.xs },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  emoji: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiText: { fontFamily: font.regular, fontSize: 16 },
}));
