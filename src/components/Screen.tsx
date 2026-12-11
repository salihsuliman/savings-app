import { Link } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { makeStyles, useTheme } from '@/theme/theme';
import { fontSize, maxFontScale, minTap, radius, space } from '@/theme/tokens';
import { Icon } from './Icon';

/** Large screen title with an optional action on the right. */
export function ScreenTitle({ title, right }: { title: string; right?: React.ReactNode }) {
  const styles = useStyles();

  return (
    <View style={styles.titleRow}>
      <Text
        style={styles.title}
        accessibilityRole="header"
        maxFontSizeMultiplier={maxFontScale.heading}>
        {title}
      </Text>
      {right}
    </View>
  );
}

export function SettingsButton() {
  const { colors } = useTheme();
  const styles = useStyles();

  return (
    <Link href="/settings" asChild>
      <Pressable
        testID="open-settings"
        accessibilityRole="button"
        accessibilityLabel="Settings"
        hitSlop={8}
        style={styles.iconButton}>
        <Icon name={{ ios: 'gearshape', android: 'settings' }} tintColor={colors.text} size={24} />
      </Pressable>
    </Link>
  );
}

export function CustomiseButton() {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Link href="/customise-home" asChild>
      <Pressable
        testID="open-customise"
        accessibilityRole="button"
        accessibilityLabel="Customise Home"
        style={styles.iconButton}>
        <Icon
          name={{ ios: 'slider.horizontal.3', android: 'tune' }}
          tintColor={colors.text}
          size={24}
        />
      </Pressable>
    </Link>
  );
}

/** A message from the last pull-to-refresh, dismissible. */
export function SyncNotice({
  message,
  onDismiss,
}: {
  message: string | null;
  onDismiss: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();

  if (!message) return null;
  return (
    <View style={styles.notice} accessibilityLiveRegion="polite" testID="sync-notice">
      <Text style={styles.noticeText} accessibilityRole="alert">
        {message}
      </Text>
      <Pressable
        onPress={onDismiss}
        accessibilityRole="button"
        accessibilityLabel="Dismiss"
        testID="sync-notice-dismiss"
        hitSlop={8}
        style={styles.iconButton}>
        <Icon name={{ ios: 'xmark', android: 'close' }} tintColor={colors.warning} size={18} />
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.sm,
  },
  title: { flexShrink: 1, fontSize: fontSize.heading, fontWeight: '700', color: colors.text },
  iconButton: {
    minWidth: minTap,
    minHeight: minTap,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginHorizontal: space.lg,
    marginBottom: space.sm,
    paddingLeft: space.lg,
    borderRadius: radius.row,
    backgroundColor: colors.warningSoft,
  },
  noticeText: {
    flex: 1,
    paddingVertical: space.md,
    fontSize: fontSize.body,
    color: colors.warning,
  },
}));
