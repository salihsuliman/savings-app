import { useQuery } from '@tanstack/react-query';
import { Link } from 'expo-router';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getSupabase } from '@/lib/supabase';
import { colors, fontSize, maxFontScale, minTap, radius, space } from '@/theme/tokens';

/** Placeholder home: proves the signed-in, RLS-scoped read path. Phase 3 builds the real screen. */
export default function HomeScreen() {
  const accounts = useQuery({
    queryKey: ['accounts', 'count'],
    queryFn: async () => {
      const { count, error } = await getSupabase()
        .from('accounts')
        .select('id', { count: 'exact', head: true });
      if (error) throw error;
      return count ?? 0;
    },
  });

  return (
    <SafeAreaView style={styles.safe} testID="home-screen">
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text
            style={styles.title}
            accessibilityRole="header"
            maxFontSizeMultiplier={maxFontScale.heading}>
            Savings
          </Text>
          <Link href="/settings" testID="home-settings-link" style={styles.link}>
            Settings
          </Link>
        </View>

        {accounts.isPending ? (
          <ActivityIndicator color={colors.accent} />
        ) : accounts.isError ? (
          <Text style={styles.error} testID="home-error" accessibilityRole="alert">
            Couldn&apos;t load your accounts. Pull to refresh arrives in Phase 3.
          </Text>
        ) : accounts.data === 0 ? (
          <View style={styles.empty} testID="home-empty">
            <Text style={styles.emptyTitle}>No bank accounts yet</Text>
            <Text style={styles.body}>
              Once bank sync is set up, your balances and spending will show here.
            </Text>
          </View>
        ) : (
          <Text style={styles.body} testID="home-account-count">
            {accounts.data} {accounts.data === 1 ? 'account' : 'accounts'} connected.
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.xl, gap: space.lg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  title: { fontSize: fontSize.heading, fontWeight: '700', color: colors.text },
  link: {
    fontSize: fontSize.body,
    color: colors.accent,
    minHeight: minTap,
    paddingVertical: space.md,
  },
  body: { fontSize: fontSize.body, color: colors.textMuted, lineHeight: 22 },
  error: { fontSize: fontSize.body, color: colors.overBudget },
  empty: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    padding: space.xl,
    gap: space.sm,
  },
  emptyTitle: { fontSize: fontSize.title, fontWeight: '600', color: colors.text },
});
