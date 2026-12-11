import type { ErrorBoundaryProps } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { makeStyles } from '@/theme/theme';
import { space } from '@/theme/tokens';

import { EmptyState } from './ui';

/** What shows if a screen breaks, instead of the whole app closing. */
export function ErrorScreen({ retry }: ErrorBoundaryProps) {
  const styles = useStyles();
  return (
    <SafeAreaView style={styles.safe} testID="error-screen">
      <View style={styles.middle}>
        <EmptyState
          title="Something went wrong"
          body="That’s a problem in the app. Your money and your data are fine."
          action={{ label: 'Try again', onPress: () => void retry(), testID: 'error-retry' }}
        />
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.background },
  middle: { flex: 1, justifyContent: 'center', padding: space.lg },
}));
