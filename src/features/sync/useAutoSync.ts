import { focusManager, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { requestSync, syncedWithin } from './useSync';

const TEN_MINUTES = 10 * 60_000;

/**
 * Keeps Kitty current without pulling down. Coming back to the app reloads what's on screen,
 * and if it's been a while, asks Endute for anything new as well. Quiet if that fails: pulling
 * down is still there, and says what went wrong.
 */
export function useAutoSync() {
  const queryClient = useQueryClient();
  useEffect(() => {
    let alive = true;
    const opened = () => {
      if (syncedWithin(TEN_MINUTES)) return;
      requestSync()
        .then(() => {
          if (alive) return queryClient.invalidateQueries();
        })
        .catch(() => {});
    };
    opened();
    const sub = AppState.addEventListener('change', (state) => {
      focusManager.setFocused(state === 'active');
      if (state === 'active') opened();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [queryClient]);
}
