/** Pull-to-refresh: ask sync-endute to sync now, then reload everything on screen. */
import { FunctionsHttpError } from '@supabase/supabase-js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { hapticSuccess } from '@/lib/haptics';
import { getSupabase } from '@/lib/supabase';

type SyncResponse = {
  status?: 'succeeded' | 'partial' | 'failed' | 'not_configured';
  error?: string;
  accountsSynced?: number;
  transactionsUpserted?: number;
};

/** What to tell the user after a sync, or null when all went well. */
export function syncMessage(res: SyncResponse | null, httpStatus?: number): string | null {
  if (httpStatus === 401) return 'Your session has ended. Sign in again to sync.';
  if (res?.error === 'forbidden') return 'Only the account that owns the bank data can sync it.';
  if (res?.error === 'owner_not_set') return 'Bank sync has no owner yet. Try again in a moment.';
  if (res?.status === 'not_configured') return "Bank sync isn't set up yet.";
  if (res?.status === 'failed')
    return "Couldn't reach your bank this time. Showing your last sync.";
  if (res?.status === 'partial') return 'Some accounts didn’t update. The rest are up to date.';
  if (res?.status === 'succeeded') return null;
  return "Couldn't sync right now. Showing your last sync.";
}

let lastAsked = 0;
/** Whether a sync was asked for in the last `ms`, by hand or otherwise. */
export const syncedWithin = (ms: number) => Date.now() - lastAsked < ms;

export async function requestSync(): Promise<string | null> {
  lastAsked = Date.now();
  const { data, error } = await getSupabase().functions.invoke<SyncResponse>('sync-endute', {
    method: 'POST',
    body: {},
  });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const res = error.context as Response;
      let body: SyncResponse | null = null;
      try {
        body = await res.json();
      } catch {
        body = null;
      }
      return syncMessage(body, res.status);
    }
    return "Couldn't sync right now. Check your connection.";
  }
  return syncMessage(data ?? null);
}

/** For RefreshControl: `refreshing`, `onRefresh`, and a message to show if it went wrong. */
export function useRefresh() {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);
  const sync = useMutation({
    mutationFn: requestSync,
    onSuccess: (msg) => {
      setMessage(msg);
      if (msg === null) hapticSuccess();
    },
    onError: () => setMessage("Couldn't sync right now. Check your connection."),
    onSettled: () => queryClient.invalidateQueries(),
  });
  return {
    refreshing: sync.isPending,
    onRefresh: () => {
      if (!sync.isPending) sync.mutate();
    },
    message,
    dismiss: () => setMessage(null),
  };
}

export type LastSync = {
  status: string;
  started_at: string;
  finished_at: string | null;
  error: string | null;
};

export function useLastSync() {
  return useQuery({
    queryKey: ['sync', 'last'],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('sync_runs')
        .select('status, started_at, finished_at, error')
        .neq('status', 'running')
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as LastSync | null;
    },
  });
}

export type ConfigStatus = { bankSync: boolean; webhooks: boolean; aiCategorisation: boolean };

export function useConfigStatus() {
  return useQuery({
    queryKey: ['config-status'],
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await getSupabase().functions.invoke<ConfigStatus>('config-status', {
        method: 'GET',
      });
      if (error) throw error;
      return data;
    },
  });
}
