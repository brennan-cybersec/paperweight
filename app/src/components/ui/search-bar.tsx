// Rounded search field with a magnifier and a clear button.
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { color, radius, space } from '@/theme';
import { Icon } from './icon';

export function SearchBar({ value, onChangeText, placeholder }: {
  value: string;
  onChangeText: (t: string) => void;
  placeholder: string;
}) {
  return (
    <View style={s.wrap}>
      <Icon name="magnifyingglass" size={17} tint={color.textMuted} />
      <TextInput
        style={s.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={color.textMuted}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        clearButtonMode="never"
      />
      {!!value && (
        <Pressable onPress={() => onChangeText('')} hitSlop={12} accessibilityRole="button" accessibilityLabel="Clear search">
          <Icon name="xmark.circle.fill" size={18} tint={color.textMuted} />
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm,
    borderWidth: 1, borderColor: color.border, borderRadius: radius.pill,
    paddingHorizontal: space.lg, height: 46, backgroundColor: color.bg,
  },
  input: { flex: 1, fontSize: 16, color: color.text, height: '100%' },
});
