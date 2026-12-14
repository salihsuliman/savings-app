import { Tabs } from 'expo-router';
import { type ColorValue, StyleSheet } from 'react-native';

import { useRenewalReminders } from '@/features/accounts/useReminders';
import { useAutoSync } from '@/features/sync/useAutoSync';
import { useTheme } from '@/theme/theme';
import { font, fontSize } from '@/theme/tokens';
import { Icon, type IconName } from '@/components/Icon';

function icon(name: IconName) {
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Icon name={name} tintColor={color} size={size - 2} />;
  }
  return TabIcon;
}

export default function TabsLayout() {
  useRenewalReminders();
  useAutoSync();
  const { colors } = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // As iOS does: the bar is a fixed height, so bigger labels would only be cut off.
        tabBarAllowFontScaling: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: StyleSheet.hairlineWidth,
        },
        tabBarLabelStyle: { fontFamily: font.medium, fontSize: fontSize.small },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarButtonTestID: 'tab-home',
          tabBarIcon: icon({ ios: 'house', android: 'home' }),
        }}
      />
      <Tabs.Screen
        name="pockets"
        options={{
          title: 'Pockets',
          tabBarButtonTestID: 'tab-pockets',
          tabBarIcon: icon({ ios: 'square.grid.2x2', android: 'grid_view' }),
        }}
      />
      <Tabs.Screen
        name="transactions"
        options={{
          title: 'Transactions',
          tabBarButtonTestID: 'tab-transactions',
          tabBarIcon: icon({ ios: 'list.bullet', android: 'receipt_long' }),
        }}
      />
      <Tabs.Screen
        name="accounts"
        options={{
          title: 'Accounts',
          tabBarButtonTestID: 'tab-accounts',
          tabBarIcon: icon({ ios: 'building.columns', android: 'account_balance' }),
        }}
      />
    </Tabs>
  );
}
