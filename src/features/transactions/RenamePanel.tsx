import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Field, Input } from '@/components/form';
import { RadioRow } from '@/components/Radio';
import { SwitchRow } from '@/components/SwitchRow';
import { makeStyles } from '@/theme/theme';
import { font, fontSize, maxFontScale, radius, space } from '@/theme/tokens';

export const NAME_MAX = 60;

type Props = {
  /** What it's called now. */
  current: string;
  /** The bank's name, when the user has given it another. */
  bankName: string | null;
  /** The name rules match on; null when the bank gave none, so only this one can change. */
  merchant: string | null;
  /** Others with the same bank name. */
  pastCount: number;
  saving: boolean;
  error: string | null;
  /** `name` null goes back to the bank's name. */
  onSave: (choice: { name: string | null; everyTime: boolean; includePast: boolean }) => void;
  onCancel: () => void;
};

/** Call it something else, this time or every time. */
export function RenamePanel(props: Props) {
  const styles = useStyles();
  const [name, setName] = useState(props.current);
  const [everyTime, setEveryTime] = useState(props.merchant !== null);
  // Renaming old ones only changes labels, so it starts on.
  const [includePast, setIncludePast] = useState(true);
  const offerPast = everyTime && props.pastCount > 0;
  const trimmed = name.trim();
  const choice = { everyTime, includePast: offerPast && includePast };

  return (
    <View style={styles.block} testID="rename-panel">
      <Text
        style={styles.title}
        accessibilityRole="header"
        maxFontSizeMultiplier={maxFontScale.heading}>
        Rename
      </Text>
      <Field label="Name">
        <Input
          testID="rename-name"
          value={name}
          onChangeText={setName}
          placeholder="Petrol"
          accessibilityLabel="New name"
          maxLength={NAME_MAX}
          autoFocus
          selectTextOnFocus
          returnKeyType="done"
        />
      </Field>
      {props.merchant !== null && (
        <View style={styles.list} accessibilityRole="radiogroup">
          <RadioRow
            testID="rename-every-time"
            label={`Every time: ${props.merchant}`}
            detail="New ones from here will get this name too"
            selected={everyTime}
            onPress={() => setEveryTime(true)}
          />
          <RadioRow
            testID="rename-just-this"
            label="Just this one"
            selected={!everyTime}
            onPress={() => setEveryTime(false)}
          />
        </View>
      )}
      {offerPast && (
        <View style={styles.past}>
          <SwitchRow
            testID="rename-include-past"
            label={`Also rename ${props.pastCount} other${props.pastCount === 1 ? '' : 's'} already here`}
            value={includePast}
            onChange={setIncludePast}
          />
        </View>
      )}
      {props.error && (
        <Text style={styles.error} accessibilityRole="alert" testID="rename-error">
          {props.error}
        </Text>
      )}
      <Button
        label="Save"
        testID="rename-save"
        loading={props.saving}
        disabled={trimmed === '' || trimmed === props.current}
        onPress={() => props.onSave({ name: trimmed, ...choice })}
      />
      {props.bankName !== null && (
        <Button
          label={`Use the bank’s name: ${props.bankName}`}
          variant="secondary"
          testID="rename-reset"
          disabled={props.saving}
          onPress={() => props.onSave({ name: null, ...choice })}
        />
      )}
      <Button
        label="Cancel"
        variant="secondary"
        testID="rename-cancel"
        disabled={props.saving}
        onPress={props.onCancel}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  block: { gap: space.lg },
  title: { fontFamily: font.display, fontSize: fontSize.title, color: colors.text },
  list: { gap: space.sm },
  past: {
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.row,
    backgroundColor: colors.surface,
  },
  error: { fontFamily: font.regular, fontSize: fontSize.body, color: colors.overBudget },
}));
