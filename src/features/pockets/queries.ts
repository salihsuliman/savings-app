import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getSupabase } from '@/lib/supabase';

import type { Pocket, PocketValues } from './model';

/** Every spending pocket in the user's order, archived ones included. */
export function usePockets() {
  return useQuery({
    queryKey: ['pockets', 'all'],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('pockets')
        .select(
          'id, name, emoji, color, description, monthly_budget, is_system, in_total, sort_order, archived_at',
        )
        .eq('kind', 'spending')
        .order('sort_order')
        .order('name');
      if (error) throw error;
      return (data ?? []) as Pocket[];
    },
  });
}

/** Refetch everything a pocket change can affect: tiles, totals, the feed and Home. */
function useInvalidate() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['pockets'] }),
      queryClient.invalidateQueries({ queryKey: ['transactions'] }),
    ]);
}

export function useSavePocket() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({
      id,
      values,
      sortOrder,
    }: {
      id: string | null;
      values: PocketValues;
      /** Where a new pocket goes. */
      sortOrder: number;
    }) => {
      const table = getSupabase().from('pockets');
      const { error } = id
        ? await table.update(values).eq('id', id)
        : await table.insert({ ...values, sort_order: sortOrder });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useArchivePocket() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) => {
      const { error } = await getSupabase()
        .from('pockets')
        .update({ archived_at: archived ? new Date().toISOString() : null })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/** Saves a new order. Optimistic, so the list moves as soon as the arrow is tapped. */
export function useReorderPockets() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['pockets', 'reorder'],
    // One at a time, so quick taps are saved in the order they were made.
    scope: { id: 'pockets-reorder' },
    mutationFn: async (ids: string[]) => {
      const { error } = await getSupabase().rpc('reorder_pockets', { p_ids: ids });
      if (error) throw error;
    },
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: ['pockets', 'all'] });
      queryClient.setQueryData<Pocket[]>(['pockets', 'all'], (old) => {
        if (!old) return old;
        const place = new Map(ids.map((id, i) => [id, i + 1]));
        return old
          .map((p) => ({ ...p, sort_order: place.get(p.id) ?? p.sort_order }))
          .sort((a, b) => a.sort_order - b.sort_order);
      });
    },
    onSettled: () => {
      // Only the last of a run of taps refetches; an earlier one would undo later taps.
      if (queryClient.isMutating({ mutationKey: ['pockets', 'reorder'] }) === 1)
        queryClient.invalidateQueries({ queryKey: ['pockets'] });
    },
  });
}

export type PocketRule = {
  id: string;
  match_key: string;
  kind: 'spend' | 'income' | 'transfer' | 'refund';
};

/** Merchants that go to this pocket every time. */
export function usePocketRules(pocketId: string) {
  return useQuery({
    queryKey: ['pockets', 'rules', pocketId],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('merchant_rules')
        .select('id, match_key, kind')
        .eq('pocket_id', pocketId)
        .order('match_key');
      if (error) throw error;
      return (data ?? []) as PocketRule[];
    },
  });
}

export function useDeleteRule() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await getSupabase().from('merchant_rules').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/** How many other transactions "also move past ones" would change. */
export function useMerchantMatchCount(transactionId: string, pocketId: string | null) {
  return useQuery({
    queryKey: ['transactions', 'matches', transactionId, pocketId],
    enabled: !!pocketId,
    queryFn: async () => {
      const { data, error } = await getSupabase().rpc('merchant_match_count', {
        p_transaction_id: transactionId,
        p_pocket_id: pocketId!,
      });
      if (error) throw error;
      return data as number;
    },
  });
}

/** Moves a transaction. Resolves to how many other transactions moved with it. */
export function useMoveTransaction() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (v: {
      transactionId: string;
      /** Null takes it out of its pocket. */
      pocketId: string | null;
      everyTime: boolean;
      includePast: boolean;
    }) => {
      const { data, error } = await getSupabase().rpc('move_transaction', {
        p_transaction_id: v.transactionId,
        // Null is allowed; the generated types don't know that.
        p_pocket_id: v.pocketId as string,
        p_every_time: v.everyTime,
        p_include_past: v.includePast,
      });
      if (error) throw error;
      return data as number;
    },
    onSuccess: invalidate,
  });
}

/** Whether a pocket counts towards "You spent". Optimistic, so the switch moves at once. */
export function useSetPocketInTotal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, inTotal }: { id: string; inTotal: boolean }) => {
      const { error } = await getSupabase()
        .from('pockets')
        .update({ in_total: inTotal })
        .eq('id', id);
      if (error) throw error;
    },
    onMutate: async ({ id, inTotal }) => {
      await queryClient.cancelQueries({ queryKey: ['pockets', 'all'] });
      const previous = queryClient.getQueryData<Pocket[]>(['pockets', 'all']);
      queryClient.setQueryData<Pocket[]>(['pockets', 'all'], (old) =>
        old?.map((p) => (p.id === id ? { ...p, in_total: inTotal } : p)),
      );
      return { previous };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(['pockets', 'all'], ctx.previous);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['pockets'] }),
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
      ]),
  });
}
