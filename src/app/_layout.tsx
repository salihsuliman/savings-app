import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useSession } from '@/features/auth/useSession';
import { SetupScreen } from '@/features/setup/SetupScreen';
import { appConfig } from '@/lib/config';
import { makeStyles, useTheme } from '@/theme/theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      {appConfig.ok ? <App /> : <SetupScreen missing={appConfig.missing} />}
    </SafeAreaProvider>
  );
}

const detailHeader = {
  headerShown: true,
  headerBackButtonDisplayMode: 'minimal',
  headerShadowVisible: false,
} as const;

function App() {
  const { scheme, colors } = useTheme();
  const styles = useStyles();
  const navigationTheme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.accent,
        background: colors.background,
        card: colors.background,
        text: colors.text,
        border: colors.border,
      },
    };
  }, [scheme, colors]);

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
      <ThemeProvider value={navigationTheme}>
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
            <Stack.Screen name="pocket/[id]" options={{ ...detailHeader, title: 'Pocket' }} />
            <Stack.Screen name="pocket-form" options={{ presentation: 'modal' }} />
            <Stack.Screen name="bucket/[id]" options={{ ...detailHeader, title: 'Savings' }} />
            <Stack.Screen name="bucket-form" options={{ presentation: 'modal' }} />
            <Stack.Screen name="savings-entry" options={{ presentation: 'modal' }} />
            <Stack.Screen name="settings" options={{ ...detailHeader, title: 'Settings' }} />
          </Stack.Protected>
          <Stack.Protected guard={!signedIn}>
            <Stack.Screen name="sign-in" />
          </Stack.Protected>
          <Stack.Screen name="auth/callback" />
        </Stack>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

const useStyles = makeStyles((colors) => ({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
}));
