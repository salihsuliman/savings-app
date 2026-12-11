import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { ColorValue } from 'react-native';
import { Platform, useWindowDimensions } from 'react-native';

export type IconName = SymbolViewProps['name'];

/**
 * An icon that stays the size it's given. On Android expo-symbols draws icons as text, which
 * grows with the phone's font size while its box doesn't, so at large sizes they came out
 * cropped. Dividing by the font scale cancels that.
 */
export function Icon({
  name,
  tintColor,
  size,
}: {
  name: IconName;
  tintColor: ColorValue;
  size: number;
}) {
  const { fontScale } = useWindowDimensions();
  return (
    <SymbolView
      name={name}
      tintColor={tintColor}
      size={Platform.OS === 'android' ? size / fontScale : size}
      style={{ width: size, height: size }}
    />
  );
}
