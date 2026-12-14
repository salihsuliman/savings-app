import { Pressable, Text, View } from 'react-native';

import { useRefresh } from '@/features/sync/useSync';
import { makeStyles, useTheme } from '@/theme/theme';
import { font, fontSize, minTap, radius, space } from '@/theme/tokens';

import { openEndute } from './endute';
import { useConnections } from './queries';
import { renewalNotices } from './renewals';
import { Icon } from '@/components/Icon';

/** On Home: banks whose access is about to run out, or has. Tapping opens Endute. */
export function RenewalBanner() {
  const { colors } = useTheme();
  const styles = useStyles();
  const { data } = useConnections();
  const refresh = useRefresh();
  const notices = renewalNotices(data ?? []);
  if (notices.length === 0) return null;

  return (
    <View style={styles.list}>
      {notices.map((n) => (
        <Pressable
          key={n.id}
          testID={`renewal-banner-${n.id}`}
          accessibilityRole="button"
          accessibilityLabel={n.text}
          accessibilityHint="Opens Endute"
          onPress={() => openEndute(refresh.onRefresh)}
          style={styles.banner}>
          <Icon
            name={{ ios: 'exclamationmark.triangle.fill', android: 'warning' }}
            tintColor={colors.warning}
            size={22}
          />
          <Text style={styles.text}>{n.text}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  list: { gap: space.sm, paddingHorizontal: space.lg },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: minTap,
    padding: space.lg,
    borderRadius: radius.row,
    backgroundColor: colors.warningSoft,
  },
  text: { fontFamily: font.semibold, flex: 1, fontSize: fontSize.body, color: colors.warning },
}));
