import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { BankLogo } from '@/components/BankLogo';
import { Button } from '@/components/Button';
import { ColorPicker, EmojiPicker, Field, FormError, FormScreen, Input } from '@/components/form';
import { RadioRow } from '@/components/Radio';
import { ErrorState, ListSkeleton } from '@/components/ui';
import { bankName } from '@/features/accounts/banks';
import { NAME_MAX } from '@/features/pockets/model';
import { useArchivePocket } from '@/features/pockets/queries';
import {
  type Bucket,
  bucketErrorMessage,
  toBucketForm,
  validateBucket,
} from '@/features/savings/model';
import { useBuckets, useLinkableAccounts, useSaveBucket } from '@/features/savings/queries';
import { hapticSuccess } from '@/lib/haptics';
import { space } from '@/theme/tokens';

/** Create a savings bucket, or edit the one in `id`. */
export default function BucketFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const buckets = useBuckets();
  const bucket = id ? buckets.data?.find((b) => b.id === id) : null;

  return (
    <FormScreen title={id ? 'Edit savings' : 'New savings bucket'} testID="bucket-form">
      {buckets.isPending ? (
        <ListSkeleton rows={4} />
      ) : buckets.isError ? (
        <ErrorState
          message="Couldn't load your savings."
          onRetry={() => buckets.refetch()}
          testID="bucket-form-error"
        />
      ) : bucket === undefined ? (
        <ErrorState message="This bucket no longer exists." testID="bucket-form-missing" />
      ) : (
        <Form bucket={bucket} all={buckets.data} />
      )}
    </FormScreen>
  );
}

function Form({ bucket, all }: { bucket: Bucket | null; all: Bucket[] }) {
  const [form, setForm] = useState(() => toBucketForm(bucket));
  const [errors, setErrors] = useState<{ name?: string; target?: string }>({});
  const accounts = useLinkableAccounts();
  const save = useSaveBucket();
  const archive = useArchivePocket();
  const busy = save.isPending || archive.isPending;
  const failed = save.error ?? archive.error;
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  // An account can feed only one bucket, so leave out the ones other buckets use.
  const taken = new Set(
    all.filter((b) => b.id !== bucket?.id && !b.archived_at).map((b) => b.linked_account_id),
  );
  const free = (accounts.data ?? []).filter((a) => !taken.has(a.id));

  const submit = () => {
    const result = validateBucket(form);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    const last = Math.max(0, ...all.map((b) => b.sort_order));
    save.mutate(
      { id: bucket?.id ?? null, values: result.values, sortOrder: last + 1 },
      {
        onSuccess: () => {
          hapticSuccess();
          router.back();
        },
      },
    );
  };

  const confirmArchive = () =>
    Alert.alert(`Archive ${bucket!.name}?`, 'You can restore it any time.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Archive',
        style: 'destructive',
        onPress: () =>
          archive.mutate(
            { id: bucket!.id, archived: true },
            { onSuccess: () => router.dismissTo('/pockets') },
          ),
      },
    ]);

  return (
    <>
      <Field label="What are you saving for?" error={errors.name}>
        <Input
          testID="bucket-name"
          value={form.name}
          onChangeText={(name) => set({ name })}
          placeholder="Holiday, deposit, rainy day…"
          accessibilityLabel="What are you saving for"
          maxLength={NAME_MAX}
          autoFocus={!bucket}
          returnKeyType="done"
        />
      </Field>
      <Field label="Target" error={errors.target}>
        <Input
          testID="bucket-target"
          value={form.target}
          onChangeText={(target) => set({ target })}
          placeholder="£2,000"
          accessibilityLabel="Target in pounds"
          keyboardType="decimal-pad"
        />
      </Field>
      <Field label="How will you track it?">
        <View style={{ gap: space.sm }} accessibilityRole="radiogroup">
          <RadioRow
            testID="bucket-manual"
            label="I’ll add it myself"
            detail="Log money as you put it aside"
            selected={form.accountId === null}
            onPress={() => set({ accountId: null })}
          />
          {free.map((a) => (
            <RadioRow
              key={a.id}
              testID={`bucket-account-${a.id}`}
              label={`${bankName(a.institution)} · ${a.name}`}
              detail="Follows this account’s balance"
              leading={<BankLogo institution={a.institution} size={28} />}
              selected={form.accountId === a.id}
              onPress={() => set({ accountId: a.id })}
            />
          ))}
        </View>
        {accounts.isError && <FormError>Couldn’t load your accounts.</FormError>}
      </Field>
      <Field label="Icon">
        <EmojiPicker value={form.emoji} onChange={(emoji) => set({ emoji })} />
      </Field>
      <Field label="Colour">
        <ColorPicker value={form.color} onChange={(color) => set({ color })} />
      </Field>

      {failed && <FormError testID="bucket-save-error">{bucketErrorMessage(failed)}</FormError>}
      <Button
        label={bucket ? 'Save' : 'Create bucket'}
        onPress={submit}
        loading={save.isPending}
        disabled={busy}
        testID="bucket-save"
      />
      {bucket && !bucket.archived_at && (
        <Button
          label="Archive bucket"
          variant="secondary"
          onPress={confirmArchive}
          loading={archive.isPending}
          disabled={busy}
          testID="bucket-archive"
        />
      )}
    </>
  );
}
