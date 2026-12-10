import { StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, fontSize, maxFontScale, space } from '@/theme/tokens';

/** Placeholder home. Phase 1 adds the session gate; Phase 3 builds the real screen. */
export default function HomeScreen() {
  return (
    <SafeAreaView style={styles.safe} testID="home-screen">
      <Text
        style={styles.title}
        accessibilityRole="header"
        maxFontSizeMultiplier={maxFontScale.heading}>
        Savings
      </Text>
      <Text style={styles.body}>Nothing here yet. Bank sync arrives in Phase 2.</Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background, padding: space.xl, gap: space.md },
  title: { fontSize: fontSize.heading, fontWeight: '700', color: colors.text },
  body: { fontSize: fontSize.body, color: colors.textMuted },
});
