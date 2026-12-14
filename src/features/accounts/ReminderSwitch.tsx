import { Linking, Switch, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { makeStyles, useTheme } from '@/theme/theme';
import { font, fontSize, minTap, space } from '@/theme/tokens';

import { RENEWAL_WARNING_DAYS } from './banks';
import { useReminderSetting } from './useReminders';

/** "Remind me before bank access runs out", with a way out if the phone is blocking it. */
export function ReminderSwitch({ testID }: { testID: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { on, blocked, toggle } = useReminderSetting();
  return (
    <View style={styles.block}>
      <View style={styles.row}>
        <View style={styles.text}>
          <Text style={styles.label}>Renewal reminders</Text>
          <Text style={styles.detail}>
            A notification {RENEWAL_WARNING_DAYS} days before a bank’s access runs out
          </Text>
        </View>
        <Switch
          testID={testID}
          value={on}
          onValueChange={toggle}
          accessibilityLabel="Renewal reminders"
          trackColor={{ true: colors.accentFill }}
        />
      </View>
      {blocked && (
        <>
          <Text style={styles.blocked} accessibilityRole="alert">
            Notifications are turned off for Kitty in your phone’s settings.
          </Text>
          <Button
            label="Open settings"
            variant="secondary"
            testID={`${testID}-settings`}
            onPress={() => Linking.openSettings()}
          />
        </>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  block: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: minTap },
  text: { flex: 1, gap: 2 },
  label: { fontFamily: font.semibold, fontSize: fontSize.body, color: colors.text },
  detail: { fontFamily: font.regular, fontSize: fontSize.caption, color: colors.textMuted },
  blocked: { fontFamily: font.regular, fontSize: fontSize.body, color: colors.warning },
}));
