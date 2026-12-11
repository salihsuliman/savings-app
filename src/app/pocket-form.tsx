import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { Button } from '@/components/Button';
import { ColorPicker, EmojiPicker, Field, FormError, FormScreen, Input } from '@/components/form';
import { ErrorState, ListSkeleton } from '@/components/ui';
import {
  DESCRIPTION_MAX,
  type FormErrors,
  NAME_MAX,
  type Pocket,
  pocketErrorMessage,
  toForm,
  validateForm,
} from '@/features/pockets/model';
import { useArchivePocket, usePockets, useSavePocket } from '@/features/pockets/queries';
import { hapticSuccess } from '@/lib/haptics';

/** Create a pocket, or edit the one in `id`. */
export default function PocketFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const pockets = usePockets();
  const pocket = id ? pockets.data?.find((p) => p.id === id) : null;

  return (
    <FormScreen title={id ? 'Edit pocket' : 'New pocket'} testID="pocket-form">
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
    </FormScreen>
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
      {
        onSuccess: () => {
          hapticSuccess();
          router.back();
        },
      },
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
        <Input
          testID="pocket-name"
          value={form.name}
          onChangeText={(name) => set({ name })}
          placeholder="Food, rent, going out…"
          accessibilityLabel="Pocket name"
          maxLength={NAME_MAX}
          autoFocus={!pocket}
          returnKeyType="done"
        />
      </Field>
      <Field label="Monthly budget (optional)" error={errors.budget}>
        <Input
          testID="pocket-budget"
          value={form.budget}
          onChangeText={(budget) => set({ budget })}
          placeholder="£0"
          accessibilityLabel="Monthly budget in pounds, optional"
          keyboardType="decimal-pad"
        />
      </Field>
      <Field label="Icon">
        <EmojiPicker value={form.emoji} onChange={(emoji) => set({ emoji })} />
      </Field>
      <Field label="Colour">
        <ColorPicker value={form.color} onChange={(color) => set({ color })} />
      </Field>
      <Field label="What goes in it? (optional)">
        <Input
          testID="pocket-description"
          value={form.description}
          onChangeText={(description) => set({ description })}
          placeholder="Corner shops, vending, coffee"
          accessibilityLabel="What goes in this pocket, optional"
          maxLength={DESCRIPTION_MAX}
          multiline
        />
      </Field>

      {failed && <FormError testID="pocket-save-error">{pocketErrorMessage(failed)}</FormError>}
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
