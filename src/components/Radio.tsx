import { Pressable, Text, View } from 'react-native';

import { makeStyles, useTheme } from '@/theme/theme';
import { font, fontSize, minTap, radius, space } from '@/theme/tokens';
import { Icon } from './Icon';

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
        <Icon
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
    minHeight: minTap + 12,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.row,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
    boxShadow: colors.cardShadow,
  },
  selected: { borderColor: colors.accent, backgroundColor: colors.accentSoft, boxShadow: 'none' },
  pressed: { opacity: 0.8 },
  text: { flex: 1, gap: 2 },
  label: { fontFamily: font.medium, fontSize: fontSize.body, color: colors.text },
  detail: { fontFamily: font.regular, fontSize: fontSize.caption, color: colors.textMuted },
}));
