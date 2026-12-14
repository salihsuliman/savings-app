import { Pressable, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Card } from '@/components/ui';
import { kindLabel } from '@/features/transactions/model';
import { makeStyles, useTheme } from '@/theme/theme';
import { font, fontSize, minTap, space } from '@/theme/tokens';

import { pocketErrorMessage, ruleName } from './model';
import { useDeleteRule, usePocketRules } from './queries';

/** Merchants that go to this pocket every time, each with a way to stop. */
export function Rules({ pocketId }: { pocketId: string }) {
  const { colors } = useTheme();
  const styles = useStyles();

  const rules = usePocketRules(pocketId);
  const remove = useDeleteRule();
  if (!rules.data?.length) return null;
  return (
    <Card style={styles.rules} testID="pocket-rules">
      <Text style={styles.rulesTitle} accessibilityRole="header">
        Goes here every time
      </Text>
      {rules.data.map((r) => (
        <View key={r.id} style={styles.rule}>
          <Text style={styles.ruleName}>
            {ruleName(r.match_key)}
            {r.kind === 'spend' ? '' : ` (${kindLabel[r.kind].toLowerCase()})`}
          </Text>
          <Pressable
            onPress={() => remove.mutate(r.id)}
            disabled={remove.isPending}
            accessibilityRole="button"
            accessibilityLabel={`Stop sending ${ruleName(r.match_key)} here`}
            testID={`rule-remove-${r.id}`}
            style={styles.ruleRemove}>
            <Icon
              name={{ ios: 'xmark', android: 'close' }}
              tintColor={colors.textMuted}
              size={18}
            />
          </Pressable>
        </View>
      ))}
      {remove.isError && (
        <Text style={styles.error} accessibilityRole="alert">
          {pocketErrorMessage(remove.error)}
        </Text>
      )}
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  rules: { gap: space.xs },
  rulesTitle: { fontFamily: font.semibold, fontSize: fontSize.body, color: colors.text },
  rule: { flexDirection: 'row', alignItems: 'center', minHeight: minTap },
  ruleName: { fontFamily: font.regular, flex: 1, fontSize: fontSize.body, color: colors.text },
  ruleRemove: {
    minWidth: minTap,
    minHeight: minTap,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: { fontFamily: font.regular, fontSize: fontSize.body, color: colors.overBudget },
}));
