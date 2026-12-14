import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { type Month, monthBounds } from '@/lib/month';
import { getSupabase } from '@/lib/supabase';

import { FEED_SELECT, type FeedRow, searchFilter } from './model';

export const PAGE_SIZE = 100;

export type FeedFilter = {
  search: string;
  accountId: string | null;
  pocketId: string | null;
  /** Leave out for all time. */
  month?: Month | null;
  /** Only hidden ones, rather than only the rest. */
  hidden?: boolean;
};

/** The full feed, newest first, 100 rows a page. */
export function useTransactionFeed(filter: FeedFilter) {
  const or = searchFilter(filter.search);
  return useInfiniteQuery({
    queryKey: [
      'transactions',
      'feed',
      {
        or,
        accountId: filter.accountId,
        pocketId: filter.pocketId,
        month: filter.month ?? null,
        hidden: !!filter.hidden,
      },
    ],
    // Each search and filter is its own list: don't hold on to them for long.
    gcTime: 5 * 60_000,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      let q = getSupabase().from('transactions').select(FEED_SELECT).eq('hidden', !!filter.hidden);
      if (or) q = q.or(or);
      if (filter.accountId) q = q.eq('account_id', filter.accountId);
      if (filter.pocketId) q = q.eq('pocket_id', filter.pocketId);
      if (filter.month) {
        const { from, to } = monthBounds(filter.month);
        q = q.gte('booking_date', from).lte('booking_date', to);
      }
      const { data, error } = await q
        .order('booking_date', { ascending: false })
        .order('created_at', { ascending: false })
        .order('id')
        .range(pageParam, pageParam + PAGE_SIZE - 1);
      if (error) throw error;
      return (data ?? []) as unknown as FeedRow[];
    },
    getNextPageParam: (last, pages) =>
      last.length < PAGE_SIZE ? undefined : pages.length * PAGE_SIZE,
  });
}

/** The month of the oldest transaction, in one pocket or overall. Null if there are none. */
export function useFirstMonth(pocketId: string | null = null, hidden = false): Month | null {
  const { data } = useQuery({
    queryKey: ['transactions', 'first-month', pocketId, hidden],
    queryFn: async () => {
      let q = getSupabase().from('transactions').select('booking_date').eq('hidden', hidden);
      if (pocketId) q = q.eq('pocket_id', pocketId);
      const { data: row, error } = await q.order('booking_date').limit(1).maybeSingle();
      if (error) throw error;
      return row ? row.booking_date.slice(0, 7) : null;
    },
  });
  return data ?? null;
}

/** The latest few, in one month or overall. */
export function useRecentTransactions(limit: number, month: Month | null, search = '') {
  const or = searchFilter(search);
  return useQuery({
    queryKey: ['transactions', 'recent', limit, month, or],
    queryFn: async () => {
      let q = getSupabase().from('transactions').select(FEED_SELECT).eq('hidden', false);
      if (or) q = q.or(or);
      if (month) {
        const { from, to } = monthBounds(month);
        q = q.gte('booking_date', from).lte('booking_date', to);
      }
      const { data, error } = await q
        .order('booking_date', { ascending: false })
        .order('created_at', { ascending: false })
        .order('id')
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as unknown as FeedRow[];
    },
  });
}

export type TransactionDetail = FeedRow & {
  value_date: string | null;
  endute_category: string | null;
  mcc: string | null;
  ai_confidence: number | null;
  categorised_at: string | null;
  /** What "every time" rules match on; null when the bank gave no name at all. */
  merchant_key: string | null;
};

export function useTransaction(id: string | undefined) {
  return useQuery({
    queryKey: ['transactions', 'detail', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('transactions')
        .select(
          `${FEED_SELECT}, value_date, endute_category, mcc, ai_confidence, categorised_at, merchant_key`,
        )
        .eq('id', id!)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as TransactionDetail | null;
    },
  });
}

export type PocketOption = { id: string; name: string; emoji: string | null };

/** Pockets for the feed filter (archived ones left out). */
export function usePocketOptions() {
  return useQuery({
    queryKey: ['pockets', 'options'],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('pockets')
        .select('id, name, emoji')
        .eq('kind', 'spending')
        .is('archived_at', null)
        .order('sort_order');
      if (error) throw error;
      return (data ?? []) as PocketOption[];
    },
  });
}
