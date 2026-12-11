/** Pieces shared by the create and edit screens. */
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { POCKET_COLORS, POCKET_EMOJI } from '@/features/pockets/model';
import { makeStyles, useTheme } from '@/theme/theme';
import { fontSize, maxFontScale, minTap, type PocketColor, radius, space } from '@/theme/tokens';

/** A modal screen with a title and a close button. */
export function FormScreen({
  title,
  testID,
  children,
}: {
  title: string;
  testID: string;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <SafeAreaView style={styles.safe} testID={testID}>
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.head}>
            <Text
              style={styles.title}
              accessibilityRole="header"
              maxFontSizeMultiplier={maxFontScale.heading}>
              {title}
            </Text>
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Close"
              testID={`${testID}-close`}
              style={styles.close}>
              <SymbolView
                name={{ ios: 'xmark', android: 'close' }}
                tintColor={colors.text}
                size={20}
              />
            </Pressable>
          </View>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {error ? <FormError>{error}</FormError> : null}
    </View>
  );
}

export function FormError({ children, testID }: { children: string; testID?: string }) {
  const styles = useStyles();
  return (
    <Text style={styles.error} accessibilityRole="alert" testID={testID}>
      {children}
    </Text>
  );
}

export function Input({ multiline, ...props }: TextInputProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <TextInput
      placeholderTextColor={colors.textMuted}
      multiline={multiline}
      {...props}
      style={[styles.input, multiline && styles.multiline]}
    />
  );
}

export function EmojiPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (emoji: string) => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.choices} accessibilityRole="radiogroup">
      {POCKET_EMOJI.map((e) => (
        <Pressable
          key={e}
          testID={`pocket-emoji-${e}`}
          onPress={() => onChange(e)}
          accessibilityRole="radio"
          accessibilityState={{ checked: value === e }}
          accessibilityLabel={`Icon ${e}`}
          style={[styles.choice, value === e && styles.choiceSelected]}>
          <Text style={styles.emoji} allowFontScaling={false}>
            {e}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function ColorPicker({
  value,
  onChange,
}: {
  value: PocketColor;
  onChange: (color: PocketColor) => void;
}) {
  const { pocketColor } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.choices} accessibilityRole="radiogroup">
      {POCKET_COLORS.map((c) => (
        <Pressable
          key={c}
          testID={`pocket-color-${c}`}
          onPress={() => onChange(c)}
          accessibilityRole="radio"
          accessibilityState={{ checked: value === c }}
          accessibilityLabel={c}
          style={[
            styles.choice,
            { backgroundColor: pocketColor(c).bg },
            value === c && { borderColor: pocketColor(c).fg },
          ]}>
          {value === c && (
            <SymbolView
              name={{ ios: 'checkmark', android: 'check' }}
              tintColor={pocketColor(c).fg}
              size={18}
            />
          )}
        </Pressable>
      ))}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  content: { padding: space.lg, gap: space.xl, paddingBottom: space.xxl * 2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  title: { flex: 1, fontSize: fontSize.heading, fontWeight: '700', color: colors.text },
  close: {
    minWidth: minTap,
    minHeight: minTap,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  field: { gap: space.sm },
  label: { fontSize: fontSize.body, fontWeight: '600', color: colors.text },
  input: {
    minHeight: minTap + 4,
    borderRadius: radius.row,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    fontSize: fontSize.body,
    color: colors.text,
  },
  multiline: { minHeight: 88, textAlignVertical: 'top' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  choice: {
    width: minTap + 4,
    height: minTap + 4,
    borderRadius: radius.row,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceSelected: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  emoji: { fontSize: 24 },
  error: { fontSize: fontSize.body, color: colors.overBudget },
}));
