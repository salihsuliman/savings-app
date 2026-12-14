import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Card, ProgressBar } from '@/components/ui';
import { tidy } from '@/features/transactions/model';
import { formatMoney, moneyLabel, toPence } from '@/lib/format';
import { getSupabase } from '@/lib/supabase';
import { makeStyles } from '@/theme/theme';
import { font, fontSize, minTap, space } from '@/theme/tokens';

const SHOWN = 5;

type Line = { name: string; spent: number; transactions: number };

/** What a pocket's spending is made of: one line per name, biggest first. */
export function usePocketBreakdown(pocketId: string, from: string, to: string) {
  return useQuery({
    queryKey: ['pockets', 'breakdown', pocketId, from, to],
    queryFn: async () => {
      const { data, error } = await getSupabase().rpc('pocket_breakdown', {
        p_pocket_id: pocketId,
        p_from: from,
        p_to: to,
      });
      if (error) throw error;
      return (data ?? []) as Line[];
    },
  });
}

/** "Petrol £155.00 · 3", with a bar showing its share. Hidden when there's nothing to break down. */
export function Breakdown({
  pocketId,
  from,
  to,
  color,
}: {
  pocketId: string;
  from: string;
  to: string;
  /** The pocket's own colour for the bars. */
  color: string;
}) {

  const styles = useStyles();
  const [all, setAll] = useState(false);
  const lines = usePocketBreakdown(pocketId, from, to).data ?? [];
  const spending = lines.filter((l) => l.spent > 0);
  if (spending.length < 2) return null;

  const biggest = toPence(spending[0].spent);
  const shown = all ? spending : spending.slice(0, SHOWN);
  return (
    <Card style={styles.card} testID="pocket-breakdown">
      <Text style={styles.title} accessibilityRole="header">
        Breakdown
      </Text>
      {shown.map((l) => {
        const pence = toPence(l.spent);
        const name = tidy(l.name);
        const count = `${l.transactions} ${l.transactions === 1 ? 'payment' : 'payments'}`;
        return (
          <View
            key={l.name}
            style={styles.line}
            accessible
            accessibilityLabel={`${name}, ${moneyLabel(pence)}, ${count}`}>
            <View style={styles.row}>
              <View style={styles.text}>
                <Text style={styles.name}>{name}</Text>
                <Text style={styles.count}>{count}</Text>
              </View>
              <Text style={styles.amount}>{formatMoney(pence)}</Text>
            </View>
            <ProgressBar
              value={biggest ? pence / biggest : 0}
              label={name}
              color={color}
            />
          </View>
        );
      })}
      {spending.length > SHOWN && (
        <Pressable
          onPress={() => setAll((v) => !v)}
          accessibilityRole="button"
          testID="breakdown-more"
          style={styles.more}>
          <Text style={styles.moreText}>{all ? 'Show fewer' : `Show all ${spending.length}`}</Text>
        </Pressable>
      )}
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: space.lg, padding: space.xl },
  title: {
    fontFamily: font.display,
    fontSize: fontSize.title,
    letterSpacing: -0.3,
    color: colors.text,
  },
  line: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: space.sm },
  text: { flex: 1, minWidth: 120 },
  name: { fontFamily: font.medium, fontSize: fontSize.body, color: colors.text },
  count: { fontFamily: font.regular, fontSize: fontSize.caption, color: colors.textMuted },
  amount: {
    fontFamily: font.displayMedium,
    fontSize: fontSize.body,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  more: { minHeight: minTap, justifyContent: 'center' },
  moreText: { fontFamily: font.medium, fontSize: fontSize.body, color: colors.accent },
}));
