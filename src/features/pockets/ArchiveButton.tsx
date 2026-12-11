import { router } from 'expo-router';
import { Alert } from 'react-native';

import { Button } from '@/components/Button';
import { FormError } from '@/components/form';

import { pocketErrorMessage } from './model';
import { useArchivePocket } from './queries';

/**
 * Archives a pocket or savings bucket, after asking. A component of its own, shown only when
 * there is something to archive: the React Compiler reads `pocket.id` while rendering, so a
 * handler inside the form that assumed a pocket would crash when creating a new one.
 */
export function ArchiveButton({
  pocket,
  label,
  warning,
  disabled,
  testID,
}: {
  pocket: { id: string; name: string };
  label: string;
  warning: string;
  disabled: boolean;
  testID: string;
}) {
  const archive = useArchivePocket();

  const confirm = () =>
    Alert.alert(`Archive ${pocket.name}?`, warning, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Archive',
        style: 'destructive',
        // A promise rather than mutate's onSuccess: archiving removes this button, and
        // callbacks belonging to something no longer on screen never run.
        onPress: () =>
          archive
            .mutateAsync({ id: pocket.id, archived: true })
            // Back past the form and the pocket's own screen.
            .then(() => router.dismissTo('/pockets'))
            .catch(() => {}),
      },
    ]);

  return (
    <>
      {archive.isError && <FormError>{pocketErrorMessage(archive.error)}</FormError>}
      <Button
        label={label}
        variant="secondary"
        onPress={confirm}
        loading={archive.isPending}
        disabled={disabled}
        testID={testID}
      />
    </>
  );
}
