/** Giving transactions your own names. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getSupabase } from '@/lib/supabase';

/** How many others "rename the ones already here" would change. */
export function useRenameMatchCount(transactionId: string) {
  return useQuery({
    queryKey: ['transactions', 'rename-matches', transactionId],
    queryFn: async () => {
      const { data, error } = await getSupabase().rpc('rename_match_count', {
        p_transaction_id: transactionId,
      });
      if (error) throw error;
      return data;
    },
  });
}

/** Names it, or with name null goes back to the bank's. Resolves to how many others changed. */
export function useRenameTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (v: {
      id: string;
      name: string | null;
      everyTime: boolean;
      includePast: boolean;
    }) => {
      const { data, error } = await getSupabase().rpc('rename_transaction', {
        p_transaction_id: v.id,
        // Null is allowed; the generated types don't know that.
        p_name: v.name as string,
        p_every_time: v.everyTime,
        p_include_past: v.includePast,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () =>
      Promise.all(
        ['transactions', 'pockets'].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      ),
  });
}
