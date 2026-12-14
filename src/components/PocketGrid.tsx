import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { PocketWithSpend } from '@/features/pockets/model';
import { layout, space, stackedRowFontScale } from '@/theme/tokens';

import { PocketTile } from './PocketTile';

/** Pocket tiles two to a row, or one at very large text sizes. */
export function PocketGrid({
  pockets,
  onPress,
}: {
  pockets: PocketWithSpend[];
  onPress: (id: string) => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const columns = fontScale >= stackedRowFontScale ? 1 : 2;
  const tileWidth = Math.floor((width - layout.gutter * 2 - space.md * (columns - 1)) / columns);
  return (
    <View style={styles.grid}>
      {pockets.map((p) => (
        <View key={p.id} style={{ width: tileWidth }}>
          <PocketTile
            id={p.id}
            name={p.name}
            emoji={p.emoji}
            color={p.color}
            budgetPence={p.budgetPence}
            spentPence={p.spentPence}
            onPress={onPress}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.md,
    paddingHorizontal: layout.gutter,
  },
});
