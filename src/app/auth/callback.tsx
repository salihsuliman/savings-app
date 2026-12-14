import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { friendlyAuthError, parseCallbackParams } from '@/features/auth/magicLink';
import { getSupabase } from '@/lib/supabase';
import { makeStyles, useTheme } from '@/theme/theme';
import { font, fontSize, space } from '@/theme/tokens';

/** The magic link opens savingsrework://auth/callback?code=…; swap the code for a session. */
export default function AuthCallback() {
  const { colors } = useTheme();
  const styles = useStyles();

  const params = useLocalSearchParams();
  const parsed = useMemo(() => parseCallbackParams(params), [params]);
  const [exchangeError, setExchangeError] = useState<string | null>(null);
  const code = parsed.kind === 'code' ? parsed.code : null;

  useEffect(() => {
    if (!code) return;
    let active = true;
    getSupabase()
      .auth.exchangeCodeForSession(code)
      .then(({ error }) => {
        if (!active) return;
        if (error) setExchangeError(friendlyAuthError(error.message));
        else router.replace('/');
      });
    return () => {
      active = false;
    };
  }, [code]);

  if (parsed.kind === 'missing') return <Redirect href="/" />;
  const error = parsed.kind === 'error' ? parsed.message : exchangeError;

  return (
    <SafeAreaView style={styles.safe} testID="auth-callback-screen">
      {error ? (
        <>
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
          <Button
            testID="auth-callback-retry"
            label="Back to sign in"
            onPress={() => router.replace('/sign-in')}
          />
        </>
      ) : (
        <>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.body}>Signing you in…</Text>
        </>
      )}
    </SafeAreaView>
  );
}

const useStyles = makeStyles((colors) => ({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
    padding: space.xl,
    gap: space.lg,
    justifyContent: 'center',
  },
  body: {
    fontFamily: font.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
    textAlign: 'center',
  },
  error: { fontFamily: font.regular, fontSize: fontSize.body, color: colors.overBudget },
}));
