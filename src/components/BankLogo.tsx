import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { bankColor, bankKey, bankLogos, bankName } from '@/features/accounts/banks';

type Props = { institution: string; size?: number };

/**
 * The bank's wordmark on a white plate at 40 pt and above; below that, or for banks without
 * a logo, a circle in the bank's colour with its initial. Decorative: the bank name is
 * always next to it in text.
 */
export function BankLogo({ institution, size = 40 }: Props) {
  const key = bankKey(institution);
  if (key && size >= 40) {
    return (
      <View
        style={[styles.plate, { height: size, width: Math.round(size * 1.8) }]}
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants">
        <Image source={bankLogos[key]} style={styles.wordmark} contentFit="contain" />
      </View>
    );
  }
  return (
    <View
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bankColor(institution),
        },
      ]}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Text
        allowFontScaling={false}
        style={[styles.initial, { fontSize: Math.round(size * 0.45) }]}>
        {bankName(institution).charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  plate: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordmark: { width: '100%', height: '100%' },
  circle: { alignItems: 'center', justifyContent: 'center' },
  initial: { color: '#FFFFFF', fontWeight: '700' },
});
