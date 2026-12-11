import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getSupabase } from '@/lib/supabase';

import type { Bucket, BucketSummary, BucketValues } from './model';

/** Every savings bucket in the user's order, archived ones included. */
export function useBuckets() {
  return useQuery({
    queryKey: ['pockets', 'savings'],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('pockets')
        .select(
          'id, name, emoji, color, target_amount, linked_account_id, sort_order, archived_at, account:accounts(id, name, institution)',
        )
        .eq('kind', 'savings')
        .order('sort_order')
        .order('name');
      if (error) throw error;
      return (data ?? []) as unknown as Bucket[];
    },
  });
}

export function useSavingsSummary() {
  return useQuery({
    queryKey: ['pockets', 'savings-summary'],
    queryFn: async () => {
      const { data, error } = await getSupabase().rpc('savings_summary');
      if (error) throw error;
      return (data ?? []) as BucketSummary[];
    },
  });
}

export type LinkableAccount = { id: string; name: string; institution: string };

/** Accounts whose balance can stand for savings. Savings accounts first. */
export function useLinkableAccounts() {
  return useQuery({
    queryKey: ['accounts', 'linkable'],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('accounts')
        .select('id, name, institution')
        .in('kind', ['savings', 'current'])
        .order('kind', { ascending: false })
        .order('sort_order');
      if (error) throw error;
      return (data ?? []) as LinkableAccount[];
    },
  });
}

export type SavingsEntry = { id: string; amount: number; entry_date: string };

export function useSavingsEntries(bucketId: string) {
  return useQuery({
    queryKey: ['pockets', 'savings-entries', bucketId],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('savings_entries')
        .select('id, amount, entry_date')
        .eq('pocket_id', bucketId)
        .order('entry_date', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as SavingsEntry[];
    },
  });
}

function useInvalidate() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ['pockets'] });
}

export function useSaveBucket() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (v: { id: string | null; values: BucketValues; sortOrder: number }) => {
      const table = getSupabase().from('pockets');
      const { error } = v.id
        ? await table.update(v.values).eq('id', v.id)
        : await table.insert({ ...v.values, kind: 'savings', sort_order: v.sortOrder });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useAddEntry() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (v: { bucketId: string; pence: number; day: string }) => {
      const { error } = await getSupabase()
        .from('savings_entries')
        .insert({ pocket_id: v.bucketId, amount: v.pence / 100, entry_date: v.day });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useDeleteEntry() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await getSupabase().from('savings_entries').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}
