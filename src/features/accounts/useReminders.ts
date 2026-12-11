/** Local notifications before bank access runs out. Off until the user turns them on. */
import 'expo-sqlite/localStorage/install';

import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { type Connection, useConnections } from './queries';
import { REMINDER_PREFIX, reminderPlan } from './renewals';

const KEY = 'renewal-reminders';
const CHANNEL = 'renewals';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

const listeners = new Set<() => void>();
const isOn = () => localStorage.getItem(KEY) === 'on';
function setOn(on: boolean) {
  if (on) localStorage.setItem(KEY, 'on');
  else localStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}

/** The on/off setting. `blocked` means the phone's own settings are refusing notifications. */
export function useReminderSetting() {
  const on = useSyncExternalStore(subscribe, isOn);
  const [blocked, setBlocked] = useState(false);
  const toggle = async (next: boolean) => {
    setBlocked(false);
    if (!next) return setOn(false);
    const { granted } = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    });
    if (granted) setOn(true);
    else setBlocked(true);
  };
  return { on, blocked, toggle };
}

async function clearScheduled() {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    all
      .filter((n) => n.identifier.startsWith(REMINDER_PREFIX))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

async function reschedule(connections: Connection[]) {
  await clearScheduled();
  const plan = reminderPlan(connections);
  if (plan.length === 0) return;
  if (process.env.EXPO_OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Bank renewals',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  for (const r of plan) {
    await Notifications.scheduleNotificationAsync({
      identifier: r.id,
      content: { title: r.title, body: r.body, data: { open: 'accounts' } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: r.date,
        channelId: CHANNEL,
      },
    });
  }
}

/** Signing out: forget the setting and cancel anything waiting. */
export async function clearReminders() {
  setOn(false);
  await clearScheduled().catch(() => {});
}

// One change at a time, so a quick off-and-on can't leave half of each.
let queue: Promise<unknown> = Promise.resolve();

/** Keeps the scheduled notifications in step with the banks. Mounted once, while signed in. */
export function useRenewalReminders() {
  const on = useSyncExternalStore(subscribe, isOn);
  const { data: connections } = useConnections();
  const response = Notifications.useLastNotificationResponse();

  useEffect(() => {
    if (on && !connections) return;
    queue = queue.then(() => (on ? reschedule(connections!) : clearScheduled())).catch(() => {});
  }, [on, connections]);

  useEffect(() => {
    if (response?.notification.request.content.data?.open !== 'accounts') return;
    router.navigate('/accounts');
    Notifications.clearLastNotificationResponse();
  }, [response]);
}
