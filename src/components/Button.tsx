import { ActivityIndicator, Text } from 'react-native';

import { makeStyles, useTheme } from '@/theme/theme';
import { font, fontSize, minTap, radius, space } from '@/theme/tokens';

import { Tappable } from './Tappable';

type Props = {
  label: string;
  onPress: () => void;
  testID: string;
  /** primary: indigo. secondary: quiet grey. plain: text only. */
  variant?: 'primary' | 'secondary' | 'plain';
  loading?: boolean;
  disabled?: boolean;
};

export function Button({ label, onPress, testID, variant = 'primary', loading, disabled }: Props) {
  const { colors } = useTheme();
  const styles = useStyles();
  const inactive = disabled || loading;
  return (
    <Tappable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={[styles.base, styles[variant], inactive && styles.dimmed]}>
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? colors.onAccent : colors.accent} />
      ) : (
        <Text style={[styles.label, styles[`${variant}Label`]]}>{label}</Text>
      )}
    </Tappable>
  );
}

const useStyles = makeStyles((colors) => ({
  base: {
    minHeight: minTap + 8,
    borderRadius: radius.pill,
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: { backgroundColor: colors.accentFill },
  secondary: { backgroundColor: colors.surfaceMuted },
  plain: { backgroundColor: 'transparent' },
  dimmed: { opacity: 0.5 },
  label: { fontFamily: font.semibold, fontSize: fontSize.body, textAlign: 'center' },
  primaryLabel: { color: colors.onAccent },
  secondaryLabel: { color: colors.text },
  plainLabel: { color: colors.accent },
}));
