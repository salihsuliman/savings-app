import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/Button';
import { Field, FormError, FormScreen, Input } from '@/components/form';
import { bucketErrorMessage, validateEntry, withProgress } from '@/features/savings/model';
import { useAddEntry, useBuckets, useSavingsSummary } from '@/features/savings/queries';
import { formatMoney, toDayString } from '@/lib/format';
import { hapticSuccess } from '@/lib/haptics';

/** Log money put into a bucket, or taken out of it. */
export default function SavingsEntryScreen() {
  const { bucket: bucketId, out } = useLocalSearchParams<{ bucket: string; out?: string }>();
  const direction = out ? 'out' : 'in';
  const buckets = useBuckets();
  const summary = useSavingsSummary();
  const add = useAddEntry();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const bucket = withProgress(buckets.data ?? [], summary.data ?? []).find(
    (b) => b.id === bucketId,
  );
  const saved = bucket?.savedPence ?? 0;

  const submit = () => {
    const result = validateEntry(text, direction, saved);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    add.mutate(
      { bucketId, pence: result.pence, day: toDayString(new Date()) },
      {
        onSuccess: () => {
          hapticSuccess();
          router.back();
        },
      },
    );
  };

  return (
    <FormScreen title={direction === 'in' ? 'Add money' : 'Take out'} testID="savings-entry">
      <Field
        label={
          bucket
            ? direction === 'in'
              ? `How much are you putting into ${bucket.name}?`
              : `How much are you taking out? ${bucket.name} has ${formatMoney(saved)}.`
            : 'How much?'
        }
        error={error ?? undefined}>
        <Input
          testID="savings-entry-amount"
          value={text}
          onChangeText={setText}
          placeholder="£50"
          accessibilityLabel="Amount in pounds"
          keyboardType="decimal-pad"
          autoFocus
        />
      </Field>
      {add.isError && <FormError>{bucketErrorMessage(add.error)}</FormError>}
      <Button
        label={direction === 'in' ? 'Add' : 'Take out'}
        onPress={submit}
        loading={add.isPending}
        disabled={!bucket || summary.isPending}
        testID="savings-entry-save"
      />
    </FormScreen>
  );
}
