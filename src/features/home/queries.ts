import { useQuery } from '@tanstack/react-query';

import { getSupabase } from '@/lib/supabase';

import type { PocketSummary } from './model';

export type Period = { period_start: string; period_end: string };

export function useCurrentPeriod() {
  return useQuery({
    queryKey: ['period', 'current'],
    queryFn: async () => {
      const { data, error } = await getSupabase().rpc('current_period').single();
      if (error) throw error;
      return data as Period;
    },
  });
}

export function usePocketSummary(period: Period | undefined) {
  return useQuery({
    queryKey: ['pockets', 'summary', period?.period_start, period?.period_end],
    enabled: !!period,
    queryFn: async () => {
      const { data, error } = await getSupabase().rpc('pocket_period_summary', {
        period_start: period!.period_start,
        period_end: period!.period_end,
      });
      if (error) throw error;
      return (data ?? []) as PocketSummary[];
    },
  });
}

/** "You spent": everything in pockets that count, whichever card it was on. */
export function useSpendingTotal(period: Period | undefined) {
  return useQuery({
    queryKey: ['pockets', 'spending-total', period?.period_start, period?.period_end],
    enabled: !!period,
    queryFn: async () => {
      const { data, error } = await getSupabase().rpc('spending_total', {
        period_start: period!.period_start,
        period_end: period!.period_end,
      });
      if (error) throw error;
      return Number(data);
    },
  });
}
