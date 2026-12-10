import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { Button } from '@/components/Button';
import { getSupabase } from '@/lib/supabase';
import { colors, fontSize, space } from '@/theme/tokens';

/** Minimal settings for Phase 1: sign out. Budget period, notifications and Connections come later. */
export default function SettingsScreen() {
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signOut() {
    setSigningOut(true);
    const { error: e } = await getSupabase().auth.signOut();
    if (e) {
      setError(e.message);
      setSigningOut(false);
    }
    // On success the session gate swaps to the sign-in screen.
  }

  return (
    <ScrollView
      style={styles.safe}
      contentContainerStyle={styles.content}
      testID="settings-screen"
      contentInsetAdjustmentBehavior="automatic">
      {error && (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
      <Button
        testID="settings-sign-out"
        label="Sign out"
        variant="secondary"
        onPress={signOut}
        loading={signingOut}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.xl, gap: space.lg },
  error: { fontSize: fontSize.body, color: colors.overBudget },
});
