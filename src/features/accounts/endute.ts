import * as WebBrowser from 'expo-web-browser';

import { ENDUTE_PORTAL_URL } from './banks';

/** Opens the Endute portal, then syncs to pick up any bank just linked or renewed. */
export async function openEndute(onReturn: () => void) {
  await WebBrowser.openBrowserAsync(ENDUTE_PORTAL_URL);
  onReturn();
}
