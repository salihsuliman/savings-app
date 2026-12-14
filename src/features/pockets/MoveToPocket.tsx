import { useState } from 'react';
import { Switch, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { RadioRow } from '@/components/Radio';
import { makeStyles, useTheme } from '@/theme/theme';
import { font, fontSize, maxFontScale, minTap, radius, space } from '@/theme/tokens';

import type { Pocket } from './model';

type Choice = Pick<Pocket, 'id' | 'name' | 'emoji' | 'color'>;

type Props = {
  pockets: Choice[];
  /** Savings buckets the user tracks by hand. */
  buckets?: Choice[];
  /** Where the transaction is now. */
  currentId: string | null;
  /** Null when the bank gave no name to remember, so only this one can move. */
  merchant: string | null;
  /** The chosen pocket, or null while picking. */
  targetId: string | null;
  onTarget: (id: string | null) => void;
  /** Other transactions from this merchant that could move too. */
  pastCount: number;
  saving: boolean;
  error: string | null;
  onMove: (choice: { everyTime: boolean; includePast: boolean }) => void;
  /** Take it out of its pocket. Left out for spending, which always has one. */
  onRemove?: () => void;
  onNewPocket: () => void;
  onCancel: () => void;
};

/** Pick a pocket, then say whether it's every time from this merchant or just this once. */
export function MoveToPocket(props: Props) {
  const { pocketColor } = useTheme();
  const styles = useStyles();

  const buckets = props.buckets ?? [];
  const target = [...props.pockets, ...buckets].find((p) => p.id === props.targetId);
  const choice = (p: Choice) => (
    <RadioRow
      key={p.id}
      testID={`move-pocket-${p.id}`}
      label={p.name}
      detail={p.id === props.currentId ? 'Here now' : undefined}
      selected={p.id === props.currentId}
      onPress={() => props.onTarget(p.id)}
      leading={
        <View style={[styles.emoji, { backgroundColor: pocketColor(p.color).bg }]}>
          <Text style={styles.emojiText} allowFontScaling={false} accessible={false}>
            {p.emoji ?? '•'}
          </Text>
        </View>
      }
    />
  );

  return target ? (
    // Keyed so the choice starts fresh for each pocket.
    <Confirm key={target.id} {...props} target={target} />
  ) : (
    <View style={styles.block} testID="move-pick">
      <Title>Move to a pocket</Title>
      <View style={styles.list} accessibilityRole="radiogroup">
        {props.pockets.map(choice)}
      </View>
      {buckets.length > 0 && (
        <>
          <Text style={styles.section} accessibilityRole="header">
            Savings
          </Text>
          <View style={styles.list} accessibilityRole="radiogroup">
            {buckets.map(choice)}
          </View>
        </>
      )}
      {props.onRemove && (
        <Button
          label="Take out of its pocket"
          variant="secondary"
          onPress={props.onRemove}
          loading={props.saving}
          testID="move-remove"
        />
      )}
      <Button
        label="New pocket"
        variant="secondary"
        onPress={props.onNewPocket}
        testID="move-new-pocket"
      />
      <Button label="Cancel" variant="secondary" onPress={props.onCancel} testID="move-cancel" />
    </View>
  );
}

function Confirm({
  target,
  merchant,
  pastCount,
  saving,
  error,
  onMove,
  onTarget,
}: Props & { target: Choice }) {
  const { colors } = useTheme();
  const styles = useStyles();

  const [everyTime, setEveryTime] = useState(merchant !== null);
  const [includePast, setIncludePast] = useState(false);
  const offerPast = everyTime && pastCount > 0;

  return (
    <View style={styles.block} testID="move-confirm">
      <Title>{`Move to ${target.emoji ? `${target.emoji} ` : ''}${target.name}`}</Title>
      {merchant !== null && (
        <View style={styles.list} accessibilityRole="radiogroup">
          <RadioRow
            testID="move-every-time"
            label={`Every time from ${merchant}`}
            detail="New ones will go here automatically"
            selected={everyTime}
            onPress={() => setEveryTime(true)}
          />
          <RadioRow
            testID="move-just-this"
            label="Just this one"
            detail="A one-off"
            selected={!everyTime}
            onPress={() => setEveryTime(false)}
          />
        </View>
      )}
      {offerPast && (
        <View style={styles.past}>
          <Text style={styles.pastText}>
            Also move {pastCount} other {pastCount === 1 ? 'transaction' : 'transactions'} from{' '}
            {merchant}
          </Text>
          <Switch
            testID="move-include-past"
            value={includePast}
            onValueChange={setIncludePast}
            accessibilityLabel={`Also move ${pastCount} other transactions from ${merchant}`}
            trackColor={{ true: colors.accentFill }}
          />
        </View>
      )}
      {error && (
        <Text style={styles.error} accessibilityRole="alert" testID="move-error">
          {error}
        </Text>
      )}
      <Button
        label="Move"
        testID="move-save"
        loading={saving}
        onPress={() => onMove({ everyTime, includePast: offerPast && includePast })}
      />
      <Button
        label="Choose another pocket"
        variant="secondary"
        testID="move-back"
        disabled={saving}
        onPress={() => onTarget(null)}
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

const useStyles = makeStyles((colors) => ({
  block: { gap: space.lg },
  title: { fontFamily: font.display, fontSize: fontSize.title, color: colors.text },
  list: { gap: space.sm },
  section: { fontFamily: font.semibold, fontSize: fontSize.body, color: colors.text },
  emoji: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiText: { fontFamily: font.regular, fontSize: 18 },
  past: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: minTap,
    padding: space.lg,
    borderRadius: radius.row,
    backgroundColor: colors.surface,
  },
  pastText: { fontFamily: font.regular, flex: 1, fontSize: fontSize.body, color: colors.text },
  error: { fontFamily: font.regular, fontSize: fontSize.body, color: colors.overBudget },
}));
