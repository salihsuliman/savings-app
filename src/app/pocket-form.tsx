import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ErrorState, ListSkeleton } from '@/components/ui';
import {
  DESCRIPTION_MAX,
  type FormErrors,
  NAME_MAX,
  type Pocket,
  POCKET_COLORS,
  POCKET_EMOJI,
  pocketErrorMessage,
  toForm,
  validateForm,
} from '@/features/pockets/model';
import { useArchivePocket, usePockets, useSavePocket } from '@/features/pockets/queries';
import { colors, fontSize, maxFontScale, minTap, pocketColor, radius, space } from '@/theme/tokens';

/** Create a pocket, or edit the one in `id`. */
export default function PocketFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const pockets = usePockets();
  const pocket = id ? pockets.data?.find((p) => p.id === id) : null;

  return (
    <SafeAreaView style={styles.safe} testID="pocket-form">
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.head}>
            <Text
              style={styles.title}
              accessibilityRole="header"
              maxFontSizeMultiplier={maxFontScale.heading}>
              {id ? 'Edit pocket' : 'New pocket'}
            </Text>
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Close"
              testID="pocket-form-close"
              style={styles.close}>
              <SymbolView
                name={{ ios: 'xmark', android: 'close' }}
                tintColor={colors.text}
                size={20}
              />
            </Pressable>
          </View>

          {pockets.isPending ? (
            <ListSkeleton rows={4} />
          ) : pockets.isError ? (
            <ErrorState
              message="Couldn't load your pockets."
              onRetry={() => pockets.refetch()}
              testID="pocket-form-error"
            />
          ) : pocket === undefined ? (
            <ErrorState message="This pocket no longer exists." testID="pocket-form-missing" />
          ) : (
            <Form pocket={pocket} all={pockets.data} />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Form({ pocket, all }: { pocket: Pocket | null; all: Pocket[] }) {
  const [form, setForm] = useState(() => toForm(pocket, all));
  const [errors, setErrors] = useState<FormErrors>({});
  const save = useSavePocket();
  const archive = useArchivePocket();
  const busy = save.isPending || archive.isPending;
  const failed = save.error ?? archive.error;
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const submit = () => {
    const result = validateForm(form);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    const last = Math.max(0, ...all.filter((p) => !p.is_system).map((p) => p.sort_order));
    save.mutate(
      { id: pocket?.id ?? null, values: result.values, sortOrder: last + 1 },
      { onSuccess: () => router.back() },
    );
  };

  const confirmArchive = () =>
    Alert.alert(
      `Archive ${pocket!.name}?`,
      'Its past transactions stay in it. New spending will go to Other. You can restore it any time.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Archive',
          style: 'destructive',
          onPress: () =>
            archive.mutate(
              { id: pocket!.id, archived: true },
              // Back past the form and the pocket's own screen.
              { onSuccess: () => router.dismissTo('/pockets') },
            ),
        },
      ],
    );

  return (
    <>
      <Field label="Name" error={errors.name}>
        <TextInput
          testID="pocket-name"
          style={styles.input}
          value={form.name}
          onChangeText={(name) => set({ name })}
          placeholder="Food, rent, going out…"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Pocket name"
          maxLength={NAME_MAX}
          autoFocus={!pocket}
          returnKeyType="done"
        />
      </Field>

      <Field label="Monthly budget (optional)" error={errors.budget}>
        <TextInput
          testID="pocket-budget"
          style={styles.input}
          value={form.budget}
          onChangeText={(budget) => set({ budget })}
          placeholder="£0"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Monthly budget in pounds, optional"
          keyboardType="decimal-pad"
        />
      </Field>

      <Field label="Icon">
        <View style={styles.choices} accessibilityRole="radiogroup">
          {POCKET_EMOJI.map((e) => (
            <Pressable
              key={e}
              testID={`pocket-emoji-${e}`}
              onPress={() => set({ emoji: e })}
              accessibilityRole="radio"
              accessibilityState={{ checked: form.emoji === e }}
              accessibilityLabel={`Icon ${e}`}
              style={[styles.choice, form.emoji === e && styles.choiceSelected]}>
              <Text style={styles.emoji} allowFontScaling={false}>
                {e}
              </Text>
            </Pressable>
          ))}
        </View>
      </Field>

      <Field label="Colour">
        <View style={styles.choices} accessibilityRole="radiogroup">
          {POCKET_COLORS.map((c) => (
            <Pressable
              key={c}
              testID={`pocket-color-${c}`}
              onPress={() => set({ color: c })}
              accessibilityRole="radio"
              accessibilityState={{ checked: form.color === c }}
              accessibilityLabel={c}
              style={[
                styles.choice,
                { backgroundColor: pocketColor(c).bg },
                form.color === c && { borderColor: pocketColor(c).fg },
              ]}>
              {form.color === c && (
                <SymbolView
                  name={{ ios: 'checkmark', android: 'check' }}
                  tintColor={pocketColor(c).fg}
                  size={18}
                />
              )}
            </Pressable>
          ))}
        </View>
      </Field>

      <Field label="What goes in it? (optional, helps the AI sort)">
        <TextInput
          testID="pocket-description"
          style={[styles.input, styles.multiline]}
          value={form.description}
          onChangeText={(description) => set({ description })}
          placeholder="Corner shops, vending, coffee"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="What goes in this pocket, optional"
          maxLength={DESCRIPTION_MAX}
          multiline
        />
      </Field>

      {failed && (
        <Text style={styles.error} accessibilityRole="alert" testID="pocket-save-error">
          {pocketErrorMessage(failed)}
        </Text>
      )}
      <Button
        label={pocket ? 'Save' : 'Create pocket'}
        onPress={submit}
        loading={save.isPending}
        disabled={busy}
        testID="pocket-save"
      />
      {pocket && !pocket.is_system && !pocket.archived_at && (
        <Button
          label="Archive pocket"
          variant="secondary"
          onPress={confirmArchive}
          loading={archive.isPending}
          disabled={busy}
          testID="pocket-archive"
        />
      )}
    </>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {error && (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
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
    borderWidth: 1,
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
});
