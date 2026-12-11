import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { FormScreen } from '@/components/form';
import { RadioRow } from '@/components/Radio';
import { type Shown, showMonth, useShownMonth } from '@/features/transactions/month';
import { useFirstMonth } from '@/features/transactions/queries';
import { monthName, monthOf, monthsBack } from '@/lib/month';
import { makeStyles } from '@/theme/theme';
import { fontSize, space } from '@/theme/tokens';

/** Jump to any month of transactions. */
export default function PickMonth() {
  const styles = useStyles();
  const shown = useShownMonth();
  const now = monthOf(new Date());
  const months = monthsBack(useFirstMonth(), now);
  const years = [...new Set(months.map((m) => m.slice(0, 4)))];

  const pick = (month: Shown) => {
    showMonth(month);
    router.back();
  };

  return (
    <FormScreen title="Show" testID="pick-month">
      <RadioRow
        label="All time"
        selected={shown === 'all'}
        onPress={() => pick('all')}
        testID="month-all"
      />
      {years.map((year) => (
        <View key={year} style={styles.year}>
          <Text style={styles.yearLabel} accessibilityRole="header">
            {year}
          </Text>
          {months
            .filter((m) => m.startsWith(year))
            .map((m) => (
              <RadioRow
                key={m}
                label={monthName(m)}
                detail={m === now ? 'This month' : undefined}
                selected={shown === m}
                onPress={() => pick(m)}
                testID={`month-${m}`}
              />
            ))}
        </View>
      ))}
    </FormScreen>
  );
}

const useStyles = makeStyles((colors) => ({
  year: { gap: space.sm },
  yearLabel: { fontSize: fontSize.body, fontWeight: '700', color: colors.text },
}));
