import { Link } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { makeStyles, useTheme } from '@/theme/theme';
import { font, fontSize, layout, maxFontScale, minTap, radius, space } from '@/theme/tokens';
import { Icon } from './Icon';

/** Large screen title with an optional action on the right. */
export function ScreenTitle({
  title,
  eyebrow,
  right,
}: {
  title: string;
  /** A small line above the title, e.g. a greeting. */
  eyebrow?: string;
  right?: React.ReactNode;
}) {
  const styles = useStyles();

  return (
    <View style={styles.titleRow}>
      <View style={styles.titleText}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text
          style={styles.title}
          accessibilityRole="header"
          maxFontSizeMultiplier={maxFontScale.heading}>
          {title}
        </Text>
      </View>
      {right}
    </View>
  );
}

/** Round icon buttons in a row, for the right of a title. */
export function HeaderButtons({ children }: { children: React.ReactNode }) {
  const styles = useStyles();
  return <View style={styles.buttons}>{children}</View>;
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
        <Icon name={{ ios: 'gearshape', android: 'settings' }} tintColor={colors.text} size={20} />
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
          size={20}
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
        style={styles.noticeClose}>
        <Icon name={{ ios: 'xmark', android: 'close' }} tintColor={colors.warning} size={18} />
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingHorizontal: layout.gutter,
    paddingTop: space.lg,
    paddingBottom: space.md,
  },
  titleText: { flexShrink: 1, gap: 2 },
  eyebrow: { fontFamily: font.medium, fontSize: fontSize.body, color: colors.textMuted },
  title: {
    fontFamily: font.display,
    fontSize: fontSize.heading,
    letterSpacing: -0.8,
    color: colors.text,
  },
  buttons: { flexDirection: 'row', gap: space.sm },
  iconButton: {
    width: minTap,
    height: minTap,
    borderRadius: minTap / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    boxShadow: colors.cardShadow,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginHorizontal: layout.gutter,
    marginBottom: space.sm,
    paddingLeft: space.lg,
    borderRadius: radius.row,
    backgroundColor: colors.warningSoft,
  },
  noticeText: {
    flex: 1,
    paddingVertical: space.md,
    fontFamily: font.regular,
    fontSize: fontSize.body,
    color: colors.warning,
  },
  noticeClose: {
    minWidth: minTap,
    minHeight: minTap,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
