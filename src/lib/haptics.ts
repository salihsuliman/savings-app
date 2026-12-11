/** Small taps of feedback. Never worth an error: phones without haptics just stay still. */
import * as Haptics from 'expo-haptics';

const quiet = (p: Promise<unknown>) => void p.catch(() => {});

/** Something the user asked for worked. */
export const hapticSuccess = () =>
  quiet(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));

/** A small step, such as moving an item one place. */
export const hapticTick = () => quiet(Haptics.selectionAsync());
