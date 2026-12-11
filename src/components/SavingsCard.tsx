import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { type BucketWithProgress, projectionText } from '@/features/savings/model';
import { formatMoney, formatMoneyShort, moneyLabel } from '@/lib/format';
import { useTheme } from '@/theme/theme';
import { fontSize, minTap, radius, space, stackedRowFontScale } from '@/theme/tokens';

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
    <Pressable
      testID={`bucket-${bucket.id}`}
      onPress={() => onPress(bucket.id)}
      accessibilityRole="button"
      accessibilityLabel={`${bucket.name}, ${moneyLabel(bucket.savedPence)} saved of ${moneyLabel(bucket.targetPence)}. ${status}`}
      style={({ pressed }) => [styles.card, { backgroundColor: c.bg }, pressed && styles.pressed]}>
      <View style={stacked ? styles.stack : styles.top}>
        <Text style={styles.emoji} accessible={false}>
          {bucket.emoji ?? '•'}
        </Text>
        <Text style={[styles.name, { color: c.fg }]}>{bucket.name}</Text>
        <Text style={[styles.amount, { color: c.fg }]}>
          {formatMoney(bucket.savedPence)} of {formatMoneyShort(bucket.targetPence)}
        </Text>
      </View>
      <ProgressBar
        value={bucket.targetPence ? bucket.savedPence / bucket.targetPence : 0}
        label={`${bucket.name} saved`}
        color={c.fg}
        trackColor={colors.tileTrack}
      />
      <Text style={[styles.status, { color: c.fg }]}>{status}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: minTap * 2,
    borderRadius: radius.tile,
    padding: space.lg,
    gap: space.sm,
  },
  pressed: { opacity: 0.85 },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  stack: { gap: space.xs },
  emoji: { fontSize: 24 },
  name: { flexGrow: 1, flexShrink: 1, fontSize: fontSize.body, fontWeight: '600' },
  amount: { fontSize: fontSize.body, fontWeight: '600', fontVariant: ['tabular-nums'] },
  status: { fontSize: fontSize.caption, fontWeight: '600' },
});
