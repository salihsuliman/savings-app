import { Switch, Text, View } from 'react-native';

import { makeStyles, useTheme } from '@/theme/theme';
import { font, fontSize, minTap, space } from '@/theme/tokens';

/** A setting with a switch. */
export function SwitchRow({
  label,
  detail,
  accessibilityLabel,
  leading,
  value,
  onChange,
  testID,
}: {
  label: string;
  detail?: string;
  /** When the label alone doesn't say what it's about, e.g. "Show amount". */
  accessibilityLabel?: string;
  leading?: React.ReactNode;
  value: boolean;
  onChange: (value: boolean) => void;
  testID: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.row}>
      {leading}
      <View style={styles.text}>
        <Text style={styles.label}>{label}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
      {/* iOS 26 draws the switch at the top of a taller box; pin the box to its real height. */}
      <View style={styles.switch}>
        <Switch
          testID={testID}
          value={value}
          onValueChange={onChange}
          accessibilityLabel={accessibilityLabel ?? label}
          trackColor={{ true: colors.accentFill }}
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: minTap + 4 },
  text: { flex: 1, gap: 2 },
  label: { fontFamily: font.regular, fontSize: fontSize.body, color: colors.text },
  detail: { fontFamily: font.regular, fontSize: fontSize.caption, color: colors.textMuted },
  switch: { height: 28, justifyContent: 'flex-start', overflow: 'visible' },
}));
