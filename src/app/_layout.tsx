import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useSession } from '@/features/auth/useSession';
import { SetupScreen } from '@/features/setup/SetupScreen';
import { appConfig } from '@/lib/config';
import { colors } from '@/theme/tokens';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {appConfig.ok ? <App /> : <SetupScreen missing={appConfig.missing} />}
    </SafeAreaProvider>
  );
}

function App() {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } }),
  );
  const session = useSession();

  if (session.status === 'loading') {
    return (
      <View style={styles.loading} testID="session-loading">
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  const signedIn = session.session !== null;
  return (
    <QueryClientProvider client={queryClient}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="transaction/[id]"
            options={{
              presentation: 'formSheet',
              sheetAllowedDetents: [0.75, 1],
              sheetGrabberVisible: true,
              sheetCornerRadius: 24,
            }}
          />
          <Stack.Screen
            name="pocket/[id]"
            options={{
              headerShown: true,
              title: 'Pocket',
              headerBackButtonDisplayMode: 'minimal',
              headerTintColor: colors.accent,
              headerTitleStyle: { color: colors.text },
              headerStyle: { backgroundColor: colors.background },
              headerShadowVisible: false,
            }}
          />
          <Stack.Screen name="pocket-form" options={{ presentation: 'modal' }} />
          <Stack.Screen
            name="settings"
            options={{
              headerShown: true,
              title: 'Settings',
              headerBackButtonDisplayMode: 'minimal',
            }}
          />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
        <Stack.Screen name="auth/callback" />
      </Stack>
    </QueryClientProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
