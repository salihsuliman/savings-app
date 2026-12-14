import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { bankColor, bankForeground, bankKey, bankLogos, bankName } from '@/features/accounts/banks';
import { useTheme } from '@/theme/theme';
import { font } from '@/theme/tokens';

type Props = {
  institution: string;
  size?: number;
  /** On a card already in the bank's colour: no tile of its own, so it melts into the card. */
  bare?: boolean;
};

/**
 * At 40 pt and above, the bank's own logo image. Its background is the bank colour, so on its
 * card it has no visible edge; elsewhere it sits on a small rounded tile. Below that, a circle in
 * the bank's colour with its initial. Decorative: the bank name is always next to it in text.
 */
export function BankLogo({ institution, size = 40, bare }: Props) {
  const { colors } = useTheme();
  const key = bankKey(institution);
  const bg = bankColor(institution);
  // A white logo on a white surface needs an outline to be seen.
  const outline =
    bg.toUpperCase() === '#FFFFFF' ? { borderWidth: 1, borderColor: colors.border } : null;

  if (key && size >= 40) {
    return (
      <View
        style={[
          bare ? styles.bare : styles.tile,
          !bare && outline,
          { height: size, width: Math.round(size * (bare ? 2.6 : 1.8)), backgroundColor: bg },
        ]}
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants">
        <Image
          source={bankLogos[key]}
          style={styles.image}
          contentFit="contain"
          contentPosition={bare ? 'left' : 'center'}
        />
      </View>
    );
  }
  return (
    <View
      style={[
        styles.circle,
        outline,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg },
      ]}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Text
        allowFontScaling={false}
        style={[
          styles.initial,
          { fontSize: Math.round(size * 0.42), color: bankForeground(institution) },
        ]}>
        {bankName(institution).charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  bare: { alignItems: 'flex-start', justifyContent: 'center' },
  image: { width: '100%', height: '100%' },
  circle: { alignItems: 'center', justifyContent: 'center' },
  initial: { fontFamily: font.display },
});
