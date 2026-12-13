/** Hiding transactions, and bringing them back. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getSupabase } from '@/lib/supabase';

import type { TxKind } from './model';

/** Hiding changes lists, pocket totals and card totals. */
function useInvalidate() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      ['transactions', 'pockets', 'accounts'].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    );
}

/** How many others "also hide the ones already here" would hide. */
export function useHideMatchCount(transactionId: string) {
  return useQuery({
    queryKey: ['transactions', 'hide-matches', transactionId],
    queryFn: async () => {
      const { data, error } = await getSupabase().rpc('hide_match_count', {
        p_transaction_id: transactionId,
      });
      if (error) throw error;
      return data;
    },
  });
}

export function useHideTransaction() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (v: { id: string; everyTime: boolean; includePast: boolean }) => {
      const { error } = await getSupabase().rpc('hide_transaction', {
        p_transaction_id: v.id,
        p_every_time: v.everyTime,
        p_include_past: v.includePast,
      });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/** Brings one back, or every one like it. Resolves to how many others came back. */
export function useUnhideTransaction() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (v: { id: string; all: boolean }) => {
      const { data, error } = await getSupabase().rpc('unhide_transaction', {
        p_transaction_id: v.id,
        p_all: v.all,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: invalidate,
  });
}

export type HideRule = { id: string; match_key: string; kind: TxKind };

/** Merchants hidden every time. */
export function useHideRules() {
  return useQuery({
    queryKey: ['transactions', 'hide-rules'],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('hide_rules')
        .select('id, match_key, kind')
        .order('match_key');
      if (error) throw error;
      return (data ?? []) as HideRule[];
    },
  });
}

/** Stops hiding new ones. The ones already hidden stay hidden. */
export function useDeleteHideRule() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await getSupabase().from('hide_rules').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/** Whether anything is hidden, or set to be. */
export function useAnyHidden(): boolean {
  const rules = useHideRules();
  const { data } = useQuery({
    queryKey: ['transactions', 'hidden-count'],
    queryFn: async () => {
      const { count, error } = await getSupabase()
        .from('transactions')
        .select('id', { count: 'exact', head: true })
        .eq('hidden', true);
      if (error) throw error;
      return count ?? 0;
    },
  });
  return (data ?? 0) > 0 || (rules.data?.length ?? 0) > 0;
}
