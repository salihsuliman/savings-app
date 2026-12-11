/** Colours for the phone's current light or dark setting. */
import { StyleSheet, useColorScheme } from 'react-native';

import {
  type Colors,
  isPocketColor,
  type Pair,
  palettes,
  pocketPalettes,
  type Scheme,
} from './tokens';

export type Theme = {
  scheme: Scheme;
  colors: Colors;
  /** A pocket's colours by name; unknown names get slate. */
  pocketColor: (name: string | null | undefined) => Pair;
  /** Every pocket colour pair, for picking one by hash. */
  pocketPairs: Pair[];
};

function build(scheme: Scheme): Theme {
  const pockets = pocketPalettes[scheme];
  return {
    scheme,
    colors: palettes[scheme],
    pocketColor: (name) => pockets[isPocketColor(name) ? name : 'slate'],
    pocketPairs: Object.values(pockets),
  };
}
const themes: Record<Scheme, Theme> = { light: build('light'), dark: build('dark') };

export function useTheme(): Theme {
  return themes[useColorScheme() === 'dark' ? 'dark' : 'light'];
}

/** StyleSheet.create for themed styles: `const useStyles = makeStyles((colors) => ({ ... }))`. */
export function makeStyles<T extends StyleSheet.NamedStyles<T> | StyleSheet.NamedStyles<any>>(
  factory: (colors: Colors) => T & StyleSheet.NamedStyles<any>,
): () => T {
  const made: Partial<Record<Scheme, T>> = {};
  return function useStyles() {
    const { scheme, colors } = useTheme();
    return (made[scheme] ??= StyleSheet.create(factory(colors)));
  };
}
