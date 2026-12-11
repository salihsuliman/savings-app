/** Small shared building blocks: Card, ProgressBar, StatusPill, EmptyState, ErrorState, Skeleton. */
import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import type { StatusTone } from '@/features/accounts/banks';
import { makeStyles, useTheme } from '@/theme/theme';
import { fontSize, maxFontScale, radius, space } from '@/theme/tokens';

import { Button } from './Button';

export function Card({
  children,
  style,
  testID,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const styles = useStyles();

  return (
    <View style={[styles.card, style]} testID={testID}>
      {children}
    </View>
  );
}

function useReduceMotion() {
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setReduceMotion(v));
    return () => {
      alive = false;
    };
  }, []);
  return reduceMotion;
}

/**
 * Thin bar; red when over. Screen readers get the percentage. Slides to a new value, or
 * jumps when the user prefers reduced motion.
 */
export function ProgressBar({
  value,
  over = false,
  label,
  color,
  trackColor,
}: {
  value: number;
  over?: boolean;
  label: string;
  color?: string;
  trackColor?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();

  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  const reduceMotion = useReduceMotion();
  const [width] = useState(() => new Animated.Value(pct));

  useEffect(() => {
    if (reduceMotion) {
      width.setValue(pct);
      return;
    }
    const slide = Animated.timing(width, { toValue: pct, duration: 450, useNativeDriver: false });
    slide.start();
    return () => slide.stop();
  }, [pct, reduceMotion, width]);

  return (
    <View
      style={[styles.track, trackColor ? { backgroundColor: trackColor } : null]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: pct }}>
      <Animated.View
        style={[
          styles.fill,
          {
            width: width.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }),
            backgroundColor: over ? colors.overBudget : (color ?? colors.accent),
          },
        ]}
      />
    </View>
  );
}

export function StatusPill({
  label,
  tone,
  testID,
}: {
  label: string;
  tone: StatusTone;
  testID?: string;
}) {
  const styles = useStyles();

  const { colors } = useTheme();
  const t = {
    ok: { bg: colors.successSoft, fg: colors.moneyIn },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    error: { bg: colors.errorSoft, fg: colors.overBudget },
  }[tone];
  return (
    <View style={[styles.pill, { backgroundColor: t.bg }]} testID={testID}>
      <Text style={[styles.pillText, { color: t.fg }]}>{label}</Text>
    </View>
  );
}

export function EmptyState({
  title,
  body,
  action,
  testID,
}: {
  title: string;
  body?: string;
  action?: { label: string; onPress: () => void; testID: string };
  testID?: string;
}) {
  const styles = useStyles();

  return (
    <Card style={styles.state} testID={testID}>
      <Text
        style={styles.stateTitle}
        accessibilityRole="header"
        maxFontSizeMultiplier={maxFontScale.heading}>
        {title}
      </Text>
      {body ? <Text style={styles.stateBody}>{body}</Text> : null}
      {action ? (
        <Button
          label={action.label}
          onPress={action.onPress}
          testID={action.testID}
          variant="secondary"
        />
      ) : null}
    </Card>
  );
}

export function ErrorState({
  message = 'Something went wrong loading this.',
  onRetry,
  testID,
}: {
  message?: string;
  onRetry?: () => void;
  testID?: string;
}) {
  const styles = useStyles();

  return (
    <Card style={[styles.state, styles.error]} testID={testID}>
      <Text style={styles.errorText} accessibilityRole="alert">
        {message}
      </Text>
      {onRetry ? (
        <Button
          label="Try again"
          onPress={onRetry}
          testID={`${testID ?? 'error'}-retry`}
          variant="secondary"
        />
      ) : null}
    </Card>
  );
}

/** Grey placeholder blocks while loading. Still when the user prefers reduced motion. */
export function Skeleton({
  height = 16,
  width = '100%',
  radius: r = 8,
  style,
}: {
  height?: number;
  width?: number | `${number}%`;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();

  const [opacity] = useState(() => new Animated.Value(0.6));
  const reduceMotion = useReduceMotion();

  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.6, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity, reduceMotion]);

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ height, width, borderRadius: r, backgroundColor: colors.border, opacity }, style]}
    />
  );
}

/** A loading block for a list of rows. Announced once to screen readers. */
export function ListSkeleton({ rows = 6, testID }: { rows?: number; testID?: string }) {
  const styles = useStyles();

  return (
    <View testID={testID} accessible accessibilityLabel="Loading" style={styles.listSkeleton}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.skeletonRow}>
          <Skeleton width={40} height={40} radius={20} />
          <View style={styles.skeletonText}>
            <Skeleton width="60%" />
            <Skeleton width="30%" height={12} />
          </View>
          <Skeleton width={56} />
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: space.lg },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceMuted, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  pill: {
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
  pillText: { fontSize: fontSize.caption, fontWeight: '600' },
  state: { gap: space.md, padding: space.xl },
  stateTitle: { fontSize: fontSize.title, fontWeight: '600', color: colors.text },
  stateBody: { fontSize: fontSize.body, color: colors.textMuted, lineHeight: 22 },
  error: { backgroundColor: colors.errorSoft },
  errorText: { fontSize: fontSize.body, color: colors.overBudget, lineHeight: 22 },
  listSkeleton: { gap: space.lg, padding: space.lg },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  skeletonText: { flex: 1, gap: space.sm },
}));
