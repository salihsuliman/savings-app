import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { RadioRow } from '@/components/Radio';
import { SwitchRow } from '@/components/SwitchRow';
import { makeStyles } from '@/theme/theme';
import { font, fontSize, maxFontScale, radius, space } from '@/theme/tokens';

type HideProps = {
  /** Null when the bank gave no name to remember, so only this one can be hidden. */
  merchant: string | null;
  /** Others like it that aren't hidden yet. */
  pastCount: number;
  /** Whether those start off included. */
  pastByDefault: boolean;
  saving: boolean;
  error: string | null;
  onHide: (choice: { everyTime: boolean; includePast: boolean }) => void;
  onCancel: () => void;
};

/** Hide this one, or every one like it. */
export function HidePanel({
  merchant,
  pastCount,
  pastByDefault,
  saving,
  error,
  onHide,
  onCancel,
}: HideProps) {
  const styles = useStyles();
  const [everyTime, setEveryTime] = useState(merchant !== null);
  const [includePast, setIncludePast] = useState(pastByDefault);
  const offerPast = everyTime && pastCount > 0;

  return (
    <View style={styles.block} testID="hide-confirm">
      <Title>Hide this?</Title>
      <Text style={styles.body}>
        It won’t show in your lists or count as spent. Your balances stay the same, and you can
        bring it back from Settings.
      </Text>
      {merchant !== null && (
        <View style={styles.list} accessibilityRole="radiogroup">
          <RadioRow
            testID="hide-every-time"
            label={`Every time: ${merchant}`}
            detail="New ones like this will be hidden too"
            selected={everyTime}
            onPress={() => setEveryTime(true)}
          />
          <RadioRow
            testID="hide-just-this"
            label="Just this one"
            selected={!everyTime}
            onPress={() => setEveryTime(false)}
          />
        </View>
      )}
      {offerPast && (
        <View style={styles.past}>
          <SwitchRow
            testID="hide-include-past"
            label={`Also hide ${pastCount} other${pastCount === 1 ? '' : 's'} already here`}
            value={includePast}
            onChange={setIncludePast}
          />
        </View>
      )}
      <Problem error={error} />
      <Button
        label="Hide"
        testID="hide-save"
        loading={saving}
        onPress={() => onHide({ everyTime, includePast: offerPast && includePast })}
      />
      <Button
        label="Cancel"
        variant="secondary"
        testID="hide-cancel"
        disabled={saving}
        onPress={onCancel}
      />
    </View>
  );
}

type ShowProps = {
  merchant: string | null;
  saving: boolean;
  error: string | null;
  onShow: (all: boolean) => void;
  onCancel: () => void;
};

/** Bring back this one, or every one like it. */
export function ShowPanel({ merchant, saving, error, onShow, onCancel }: ShowProps) {
  const styles = useStyles();
  const [all, setAll] = useState(false);
  return (
    <View style={styles.block} testID="show-confirm">
      <Title>Show this again?</Title>
      {merchant !== null && (
        <View style={styles.list} accessibilityRole="radiogroup">
          <RadioRow
            testID="show-just-this"
            label="Just this one"
            selected={!all}
            onPress={() => setAll(false)}
          />
          <RadioRow
            testID="show-all"
            label={`All like it: ${merchant}`}
            detail="And stop hiding new ones"
            selected={all}
            onPress={() => setAll(true)}
          />
        </View>
      )}
      <Problem error={error} />
      <Button label="Show" testID="show-save" loading={saving} onPress={() => onShow(all)} />
      <Button
        label="Cancel"
        variant="secondary"
        testID="show-cancel"
        disabled={saving}
        onPress={onCancel}
      />
    </View>
  );
}

function Title({ children }: { children: string }) {
  const styles = useStyles();
  return (
    <Text
      style={styles.title}
      accessibilityRole="header"
      maxFontSizeMultiplier={maxFontScale.heading}>
      {children}
    </Text>
  );
}

function Problem({ error }: { error: string | null }) {
  const styles = useStyles();
  if (!error) return null;
  return (
    <Text style={styles.error} accessibilityRole="alert" testID="hide-error">
      {error}
    </Text>
  );
}

const useStyles = makeStyles((colors) => ({
  block: { gap: space.lg },
  title: { fontFamily: font.display, fontSize: fontSize.title, color: colors.text },
  body: {
    fontFamily: font.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
    lineHeight: 22,
  },
  list: { gap: space.sm },
  past: {
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.row,
    backgroundColor: colors.surface,
  },
  error: { fontFamily: font.regular, fontSize: fontSize.body, color: colors.overBudget },
}));
