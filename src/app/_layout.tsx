import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SetupScreen } from '@/features/setup/SetupScreen';
import { appConfig } from '@/lib/config';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {appConfig.ok ? (
        <Stack screenOptions={{ headerShown: false }} />
      ) : (
        <SetupScreen missing={appConfig.missing} />
      )}
    </SafeAreaProvider>
  );
}
