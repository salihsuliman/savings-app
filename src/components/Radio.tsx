import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';

import { makeStyles, useTheme } from '@/theme/theme';
import { fontSize, minTap, radius, space } from '@/theme/tokens';

/** One option in a set. The selected one has a tick as well as a colour. */
export function RadioRow({
  label,
  detail,
  leading,
  selected,
  onPress,
  testID,
}: {
  label: string;
  detail?: string;
  leading?: React.ReactNode;
  selected: boolean;
  onPress: () => void;
  testID: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={detail ? `${label}. ${detail}` : label}
      style={({ pressed }) => [styles.row, selected && styles.selected, pressed && styles.pressed]}>
      {leading}
      <View style={styles.text}>
        <Text style={styles.label}>{label}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
      {selected && (
        <SymbolView
          name={{ ios: 'checkmark.circle.fill', android: 'check_circle' }}
          tintColor={colors.accent}
          size={22}
        />
      )}
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: minTap + 8,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.row,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  selected: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  pressed: { opacity: 0.8 },
  text: { flex: 1, gap: 2 },
  label: { fontSize: fontSize.body, fontWeight: '600', color: colors.text },
  detail: { fontSize: fontSize.caption, color: colors.textMuted },
}));
