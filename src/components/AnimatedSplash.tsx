/**
 * The opening animation. The native splash screen is its first frame: the Kitty pot with empty
 * bars. This draws the same frame on top of the app, then a coin drops in, the bars fill and the
 * name appears, before it all fades into the app. With Reduce Motion on, it only fades.
 */
import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/theme';
import { font } from '@/theme/tokens';

/** Matches `imageWidth` for expo-splash-screen in app.json, so the hand-off doesn't jump. */
const SIZE = 132;
/** The artwork is drawn on a 1024 square. */
const u = (n: number) => (n * SIZE) / 1024;

const INDIGO = '#3D5AFE';
const COIN = { x: 512, y: 288.6, r: 81.6 };
const BARS = [
  { y: 482.4, width: 326.4, color: INDIGO },
  { y: 572.2, width: 240.7, color: '#FF8A3D' },
  { y: 661.9, width: 163.2, color: '#1FA66A' },
];
const BAR_X = 348.8;
const BAR_H = 49;

// The app says when it has something to show; until then the native splash stays up.
let appReady = false;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ fade: true, duration: 250 });

/** Call when the first screen is ready. Safe to call more than once. */
export function hideSplash() {
  if (appReady) return;
  appReady = true;
  listeners.forEach((fn) => fn());
}

export function AnimatedSplash() {
  const { colors } = useTheme();
  const ready = useSyncExternalStore(subscribe, () => appReady);
  const [potLoaded, setPotLoaded] = useState(false);
  const [done, setDone] = useState(false);

  const [v] = useState(() => ({
    coin: new Animated.Value(0),
    bars: BARS.map(() => new Animated.Value(0)),
    squash: new Animated.Value(1),
    word: new Animated.Value(0),
    out: new Animated.Value(1),
  }));

  useEffect(() => {
    if (!ready || !potLoaded) return;
    let alive = true;
    let running: Animated.CompositeAnimation | null = null;

    (async () => {
      await SplashScreen.hideAsync().catch(() => {});
      const still = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false);
      if (!alive) return;

      const fadeOut = Animated.timing(v.out, {
        toValue: 0,
        duration: 320,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      });

      if (still) {
        v.coin.setValue(1);
        v.bars.forEach((b) => b.setValue(1));
        v.word.setValue(1);
        running = Animated.sequence([Animated.delay(450), fadeOut]);
      } else {
        const fill = (b: Animated.Value) =>
          Animated.timing(b, {
            toValue: 1,
            duration: 380,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: false,
          });
        running = Animated.sequence([
          // Let the native splash finish fading first.
          Animated.delay(180),
          Animated.parallel([
            Animated.spring(v.coin, {
              toValue: 1,
              tension: 120,
              friction: 9,
              useNativeDriver: false,
            }),
            // The pot gives a little as the coin lands.
            Animated.sequence([
              Animated.delay(260),
              Animated.timing(v.squash, {
                toValue: 0.96,
                duration: 90,
                easing: Easing.out(Easing.quad),
                useNativeDriver: false,
              }),
              Animated.spring(v.squash, {
                toValue: 1,
                tension: 180,
                friction: 6,
                useNativeDriver: false,
              }),
            ]),
            Animated.sequence([Animated.delay(320), Animated.stagger(110, v.bars.map(fill))]),
            Animated.sequence([
              Animated.delay(560),
              Animated.timing(v.word, {
                toValue: 1,
                duration: 360,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: false,
              }),
            ]),
          ]),
          Animated.delay(260),
          fadeOut,
        ]);
      }
      running.start(({ finished }) => finished && alive && setDone(true));
    })();

    return () => {
      alive = false;
      running?.stop();
    };
  }, [ready, potLoaded, v]);

  if (done) return null;

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.screen, { backgroundColor: colors.background, opacity: v.out }]}>
      <View style={styles.box}>
        <Animated.View
          style={[
            styles.tile,
            {
              transform: [
                { scale: v.squash },
                { scale: v.out.interpolate({ inputRange: [0, 1], outputRange: [1.06, 1] }) },
              ],
            },
          ]}>
          <Animated.View
            style={[
              styles.coin,
              {
                transform: [
                  {
                    translateY: v.coin.interpolate({
                      inputRange: [0, 1],
                      outputRange: [-u(COIN.y + COIN.r + 60), 0],
                    }),
                  },
                ],
              },
            ]}>
            <View style={styles.coinRing} />
          </Animated.View>
          <Image
            source={require('../../assets/splash/pot.png')}
            style={styles.pot}
            contentFit="contain"
            transition={null}
            onLoad={() => setPotLoaded(true)}
            onError={() => setPotLoaded(true)}
          />
          {BARS.map((b, i) => (
            <Animated.View
              key={b.color}
              style={[
                styles.bar,
                {
                  top: u(b.y),
                  backgroundColor: b.color,
                  width: v.bars[i].interpolate({
                    inputRange: [0, 1],
                    outputRange: [u(BAR_H), u(b.width)],
                  }),
                  opacity: v.bars[i].interpolate({
                    inputRange: [0, 0.15, 1],
                    outputRange: [0, 1, 1],
                  }),
                },
              ]}
            />
          ))}
        </Animated.View>
        <Animated.Text
          allowFontScaling={false}
          style={[
            styles.word,
            {
              color: colors.text,
              opacity: v.word,
              transform: [
                { translateY: v.word.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) },
              ],
            },
          ]}>
          Kitty
        </Animated.Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  box: { width: SIZE, height: SIZE },
  tile: {
    width: SIZE,
    height: SIZE,
    borderRadius: u(229),
    backgroundColor: INDIGO,
    overflow: 'hidden',
  },
  coin: {
    position: 'absolute',
    left: u(COIN.x - COIN.r),
    top: u(COIN.y - COIN.r),
    width: u(COIN.r * 2),
    height: u(COIN.r * 2),
    borderRadius: u(COIN.r),
    backgroundColor: '#FFC24B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coinRing: {
    width: u(122.4),
    height: u(122.4),
    borderRadius: u(61.2),
    borderWidth: u(12.2),
    borderColor: '#E39B12',
  },
  pot: { position: 'absolute', top: 0, left: 0, width: SIZE, height: SIZE },
  bar: { position: 'absolute', left: u(BAR_X), height: u(BAR_H), borderRadius: u(BAR_H / 2) },
  word: {
    position: 'absolute',
    top: SIZE + 22,
    left: -100,
    right: -100,
    textAlign: 'center',
    fontFamily: font.display,
    fontSize: 34,
    letterSpacing: -0.8,
  },
});
