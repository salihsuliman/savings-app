import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { sendMagicLink } from '@/features/auth/magicLink';
import { getSupabase } from '@/lib/supabase';
import { makeStyles, useTheme } from '@/theme/theme';
import { font, fontSize, maxFontScale, minTap, radius, space } from '@/theme/tokens';

type State =
  | { step: 'enter' }
  | { step: 'sending' }
  | { step: 'sent'; email: string }
  | { step: 'error'; message: string };

export default function SignInScreen() {
  const { colors } = useTheme();
  const styles = useStyles();

  const [email, setEmail] = useState('');
  const [state, setState] = useState<State>({ step: 'enter' });

  async function submit() {
    setState({ step: 'sending' });
    const result = await sendMagicLink(getSupabase(), email);
    setState(
      result.ok ? { step: 'sent', email: result.email } : { step: 'error', message: result.error },
    );
  }

  return (
    <SafeAreaView style={styles.safe} testID="sign-in-screen">
      <KeyboardAvoidingView
        style={styles.content}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Text
          style={styles.title}
          accessibilityRole="header"
          maxFontSizeMultiplier={maxFontScale.heading}>
          Sign in
        </Text>

        {state.step === 'sent' ? (
          <View style={styles.sent} testID="sign-in-sent">
            <Text style={styles.body}>
              Check {state.email} for a sign-in link. Open it on this phone to continue.
            </Text>
            <Button
              testID="sign-in-different-email"
              label="Use a different email"
              variant="secondary"
              onPress={() => setState({ step: 'enter' })}
            />
          </View>
        ) : (
          <>
            <Text style={styles.body}>We&apos;ll email you a link. No password needed.</Text>
            <TextInput
              testID="sign-in-email"
              accessibilityLabel="Email address"
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={colors.textMuted}
              keyboardType="email-address"
              textContentType="emailAddress"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="send"
              onSubmitEditing={submit}
            />
            {state.step === 'error' && (
              <Text style={styles.error} testID="sign-in-error" accessibilityRole="alert">
                {state.message}
              </Text>
            )}
            <Button
              testID="sign-in-submit"
              label="Email me a sign-in link"
              onPress={submit}
              loading={state.step === 'sending'}
              disabled={email.trim().length === 0}
            />
          </>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { flex: 1, padding: space.xl, gap: space.lg },
  title: {
    fontFamily: font.display,
    fontSize: fontSize.heading,
    letterSpacing: -0.6,
    color: colors.text,
  },
  body: {
    fontFamily: font.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
    lineHeight: 22,
  },
  input: {
    fontFamily: font.regular,
    minHeight: minTap + 8,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
    boxShadow: colors.cardShadow,
    paddingHorizontal: space.lg,
    fontSize: fontSize.body,
    color: colors.text,
  },
  error: { fontFamily: font.regular, fontSize: fontSize.body, color: colors.overBudget },
  sent: { gap: space.lg },
}));
