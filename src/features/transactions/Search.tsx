/** The search field on every list of transactions, and the state behind it. */
import { useEffect, useState } from 'react';
import { Pressable, type StyleProp, TextInput, View, type ViewStyle } from 'react-native';

import { Icon } from '@/components/Icon';
import { makeStyles, useTheme } from '@/theme/theme';
import { font, fontSize, maxFontScale, minTap, radius, space } from '@/theme/tokens';

import { searchPattern } from './model';

/**
 * What's typed, and the settled version to query with. `searching` is true once there's
 * something to look for; a search looks through every month.
 */
export function useSearch(initial = '') {
  const [text, setText] = useState(initial);
  const [query, setQuery] = useState(initial);
  useEffect(() => {
    const t = setTimeout(() => setQuery(text), 300);
    return () => clearTimeout(t);
  }, [text]);
  return { text, setText, query, searching: !!searchPattern(query) };
}

export function SearchField({
  value,
  onChangeText,
  label,
  testID,
  style,
}: {
  value: string;
  onChangeText: (text: string) => void;
  /** For screen readers, e.g. "Search Food". */
  label: string;
  testID: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.box, style]}>
      <Icon
        name={{ ios: 'magnifyingglass', android: 'search' }}
        tintColor={colors.textMuted}
        size={18}
      />
      <TextInput
        testID={testID}
        value={value}
        onChangeText={onChangeText}
        placeholder="Search"
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={label}
        returnKeyType="search"
        autoCorrect={false}
        // As iOS search bars do: past this it would crowd out the list.
        maxFontSizeMultiplier={maxFontScale.display}
        style={styles.input}
      />
      {value.length > 0 && (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          testID={`${testID}-clear`}
          hitSlop={8}
          style={styles.clear}>
          <Icon
            name={{ ios: 'xmark.circle.fill', android: 'cancel' }}
            tintColor={colors.textMuted}
            size={18}
          />
        </Pressable>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingLeft: space.lg,
    paddingRight: space.xs,
    minHeight: minTap + 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  input: {
    fontFamily: font.regular,
    flex: 1,
    fontSize: fontSize.body,
    color: colors.text,
    paddingVertical: space.sm,
  },
  clear: { minWidth: minTap, minHeight: minTap, alignItems: 'center', justifyContent: 'center' },
}));
