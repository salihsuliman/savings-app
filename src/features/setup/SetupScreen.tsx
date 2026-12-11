import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { makeStyles } from '@/theme/theme';
import { fontSize, maxFontScale, radius, space } from '@/theme/tokens';

type Props = { missing: { key: string; reason: string }[] };

/** Shown instead of the app when the EXPO_PUBLIC_ config is missing or still a placeholder. */
export function SetupScreen({ missing }: Props) {
  const styles = useStyles();

  return (
    <SafeAreaView style={styles.safe} testID="setup-screen">
      <ScrollView contentContainerStyle={styles.content}>
        <Text
          style={styles.title}
          accessibilityRole="header"
          maxFontSizeMultiplier={maxFontScale.heading}>
          Setup needed
        </Text>
        <Text style={styles.body}>
          The app can&apos;t reach its database yet. Add these values to the .env file at the
          project root, then restart the dev server.
        </Text>
        {missing.map((m) => (
          <View key={m.key} style={styles.row} testID={`setup-missing-${m.key}`}>
            <Text style={styles.key}>{m.key}</Text>
            <Text style={styles.reason}>{m.reason}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.xl, gap: space.lg },
  title: { fontSize: fontSize.heading, fontWeight: '700', color: colors.text },
  body: { fontSize: fontSize.body, color: colors.textMuted, lineHeight: 22 },
  row: {
    backgroundColor: colors.surface,
    borderRadius: radius.row,
    padding: space.lg,
    gap: space.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  key: { fontSize: fontSize.body, fontWeight: '600', color: colors.text },
  reason: { fontSize: fontSize.caption, color: colors.overBudget },
}));
