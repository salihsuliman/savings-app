import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { type BucketWithProgress, projectionText } from '@/features/savings/model';
import { formatMoneyShort, moneyLabel } from '@/lib/format';
import { useTheme } from '@/theme/theme';
import { font, fontSize, minTap, radius, space, stackedRowFontScale } from '@/theme/tokens';

import { Money } from './Money';
import { Tappable } from './Tappable';
import { ProgressBar } from './ui';

/** A savings bucket in a list: how much is saved, and when it should be done. */
export function SavingsCard({
  bucket,
  onPress,
}: {
  bucket: BucketWithProgress;
  onPress: (id: string) => void;
}) {
  const { colors, pocketColor } = useTheme();
  // Side by side, a long name at a very large text size would break mid-word.
  const stacked = useWindowDimensions().fontScale >= stackedRowFontScale;
  const c = pocketColor(bucket.color);
  const status = projectionText(bucket);

  return (
    <Tappable
      testID={`bucket-${bucket.id}`}
      onPress={() => onPress(bucket.id)}
      accessibilityRole="button"
      accessibilityLabel={`${bucket.name}, ${moneyLabel(bucket.savedPence)} saved of ${moneyLabel(bucket.targetPence)}. ${status}`}
      style={[styles.card, { backgroundColor: colors.surface, boxShadow: colors.cardShadow }]}>
      <View style={stacked ? styles.stack : styles.top}>
        <View style={[styles.badge, { backgroundColor: c.bg }]}>
          <Text style={styles.emoji} accessible={false} allowFontScaling={false}>
            {bucket.emoji ?? '•'}
          </Text>
        </View>
        <View style={styles.text}>
          <Text style={[styles.name, { color: colors.text }]}>{bucket.name}</Text>
          <Text style={[styles.status, { color: colors.textMuted }]}>{status}</Text>
        </View>
        <View style={styles.amounts}>
          <Money pence={bucket.savedPence} size="body" />
          <Text style={[styles.status, { color: colors.textMuted }]}>
            of {formatMoneyShort(bucket.targetPence)}
          </Text>
        </View>
      </View>
      <ProgressBar
        value={bucket.targetPence ? bucket.savedPence / bucket.targetPence : 0}
        label={`${bucket.name} saved`}
        color={c.fg}
        trackColor={colors.tileTrack}
      />
    </Tappable>
  );
}

const styles = StyleSheet.create({
  card: { minHeight: minTap * 2, borderRadius: radius.card, padding: space.lg, gap: space.md },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  stack: { gap: space.sm },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 20 },
  text: { flex: 1, gap: 2 },
  name: { fontFamily: font.semibold, fontSize: fontSize.body },
  amounts: { alignItems: 'flex-end', gap: 2 },
  status: { fontFamily: font.regular, fontSize: fontSize.caption },
});
