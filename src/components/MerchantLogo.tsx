import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/theme';
import { font } from '@/theme/tokens';

type Props = { name: string; size?: number; uri?: string | null; emoji?: string | null };

/** Same name, same colour, every time. */
function hash(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return h;
}

/**
 * Merchant logo with an initial-letter fallback. `uri` stays unset until a logo service is
 * chosen (a stop-and-ask point in the plan); the fallback is what shows today.
 */
export function MerchantLogo({ name, size = 40, uri, emoji }: Props) {
  const [failed, setFailed] = useState(false);
  const { pocketPairs } = useTheme();
  const c = pocketPairs[hash(name) % pocketPairs.length];
  const round = { width: size, height: size, borderRadius: size / 2 };

  if (uri && !failed) {
    return (
      <Image
        source={{ uri }}
        style={[styles.image, round]}
        contentFit="cover"
        onError={() => setFailed(true)}
        accessible={false}
      />
    );
  }
  return (
    <View
      style={[styles.circle, round, { backgroundColor: c.bg }]}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Text
        allowFontScaling={false}
        style={{ fontFamily: font.display, fontSize: Math.round(size * 0.4), color: c.fg }}>
        {emoji ?? (name.trim().charAt(0).toUpperCase() || '?')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center' },
  image: { backgroundColor: '#FFFFFF' },
});
