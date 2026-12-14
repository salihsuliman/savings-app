import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/ui';
import { ReminderSwitch } from '@/features/accounts/ReminderSwitch';
import { clearReminders } from '@/features/accounts/useReminders';
import { getSupabase } from '@/lib/supabase';
import { makeStyles } from '@/theme/theme';
import { font, fontSize, layout, space } from '@/theme/tokens';

/** Reminders, hidden transactions and sign out. */
export default function SettingsScreen() {
  const styles = useStyles();

  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signOut() {
    setSigningOut(true);
    const { error: e } = await getSupabase().auth.signOut();
    if (e) {
      setError(e.message);
      setSigningOut(false);
      return;
    }
    await clearReminders();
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
      <Card>
        <ReminderSwitch testID="settings-reminders" />
      </Card>
      <Button
        testID="settings-hidden"
        label="Hidden transactions"
        variant="secondary"
        onPress={() => router.push('/hidden')}
      />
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

const useStyles = makeStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: layout.gutter, gap: space.md },
  error: { fontFamily: font.regular, fontSize: fontSize.body, color: colors.overBudget },
}));
