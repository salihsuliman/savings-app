import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';

import { useRenewalReminders } from '@/features/accounts/useReminders';
import { useAutoSync } from '@/features/sync/useAutoSync';
import { useTheme } from '@/theme/theme';
import { Icon, type IconName } from '@/components/Icon';

function icon(name: IconName) {
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Icon name={name} tintColor={color} size={size} />;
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
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarButtonTestID: 'tab-home',
          tabBarIcon: icon({ ios: 'house.fill', android: 'home' }),
        }}
      />
      <Tabs.Screen
        name="pockets"
        options={{
          title: 'Pockets',
          tabBarButtonTestID: 'tab-pockets',
          tabBarIcon: icon({ ios: 'square.grid.2x2.fill', android: 'grid_view' }),
        }}
      />
      <Tabs.Screen
        name="transactions"
        options={{
          title: 'Transactions',
          tabBarButtonTestID: 'tab-transactions',
          tabBarIcon: icon({ ios: 'list.bullet.rectangle', android: 'receipt_long' }),
        }}
      />
      <Tabs.Screen
        name="accounts"
        options={{
          title: 'Accounts',
          tabBarButtonTestID: 'tab-accounts',
          tabBarIcon: icon({ ios: 'building.columns.fill', android: 'account_balance' }),
        }}
      />
    </Tabs>
  );
}
