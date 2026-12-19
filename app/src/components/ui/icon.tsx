// Apple's SF Symbols, so icons match iOS.
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { ColorValue } from 'react-native';

import { color } from '@/theme';

export function Icon({ name, size = 20, tint = color.text, weight }: {
  name: SymbolViewProps['name'];
  size?: number;
  tint?: ColorValue;
  weight?: SymbolViewProps['weight'];
}) {
  return <SymbolView name={name} size={size} tintColor={tint} weight={weight} />;
}
