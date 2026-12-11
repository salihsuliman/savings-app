import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getSupabase } from '@/lib/supabase';

export type AccountOverview = {
  id: string;
  name: string;
  institution: string;
  kind: 'current' | 'credit_card' | 'savings' | 'other';
  currency: string;
  balance: number | null;
  balance_fetched_at: string | null;
  last_synced_at: string | null;
  spent_this_period: number;
  period_start: string;
  period_end: string;
  /** Left off Home. */
  is_hidden: boolean;
  /** On Home, but without its amount. */
  hide_amount: boolean;
};

/** Every account with balance and spend this period (the account_overview view). */
export function useAccountOverview() {
  return useQuery({
    queryKey: ['accounts', 'overview'],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('account_overview')
        .select(
          'id, name, institution, kind, currency, balance, balance_fetched_at, last_synced_at, spent_this_period, period_start, period_end, is_hidden, hide_amount',
        )
        .neq('kind', 'other')
        .order('sort_order')
        .order('name');
      if (error) throw error;
      return (data ?? []) as AccountOverview[];
    },
  });
}

export type ConnectionAccount = {
  id: string;
  name: string;
  kind: AccountOverview['kind'];
  currency: string;
  balance: number | null;
  balance_fetched_at: string | null;
  /** When the bank last sent new transactions, by way of Endute. */
  last_synced_at: string | null;
  is_hidden: boolean;
  masked_identifier: string | null;
  sort_order: number;
};

export type Connection = {
  id: string;
  institution: string;
  status: string;
  consent_renewal_due: string | null;
  expires_at: string | null;
  accounts: ConnectionAccount[];
};

/** Every connected bank with all its accounts, hidden ones included. */
export function useConnections() {
  return useQuery({
    queryKey: ['accounts', 'connections'],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('bank_connections')
        .select(
          'id, institution, status, consent_renewal_due, expires_at, accounts(id, name, kind, currency, balance, balance_fetched_at, last_synced_at, is_hidden, masked_identifier, sort_order)',
        )
        .order('institution');
      if (error) throw error;
      const rows = (data ?? []) as Connection[];
      for (const c of rows)
        c.accounts.sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
      // Working connections first, then problems; an old failed attempt with no accounts last.
      const rank = (c: Connection) => (c.status === 'linked' ? 0 : c.accounts.length > 0 ? 1 : 2);
      return rows.sort((a, b) => rank(a) - rank(b) || a.institution.localeCompare(b.institution));
    },
  });
}

/** Show or hide an account on Home and in totals. Optimistic. */
export function useSetAccountHidden() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, hidden }: { id: string; hidden: boolean }) => {
      const { error } = await getSupabase()
        .from('accounts')
        .update({ is_hidden: hidden })
        .eq('id', id);
      if (error) throw error;
    },
    onMutate: async ({ id, hidden }) => {
      await queryClient.cancelQueries({ queryKey: ['accounts', 'connections'] });
      const previous = queryClient.getQueryData<Connection[]>(['accounts', 'connections']);
      queryClient.setQueryData<Connection[]>(['accounts', 'connections'], (old) =>
        old?.map((c) => ({
          ...c,
          accounts: c.accounts.map((a) => (a.id === id ? { ...a, is_hidden: hidden } : a)),
        })),
      );
      return { previous };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(['accounts', 'connections'], ctx.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['accounts'] }),
  });
}

/** How an account shows on Home. Optimistic, so the switches move at once. */
export function useSetAccountDisplay() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...change
    }: { id: string } & Partial<Pick<AccountOverview, 'is_hidden' | 'hide_amount'>>) => {
      const { error } = await getSupabase().from('accounts').update(change).eq('id', id);
      if (error) throw error;
    },
    onMutate: async ({ id, ...change }) => {
      await queryClient.cancelQueries({ queryKey: ['accounts', 'overview'] });
      const previous = queryClient.getQueryData<AccountOverview[]>(['accounts', 'overview']);
      queryClient.setQueryData<AccountOverview[]>(['accounts', 'overview'], (old) =>
        old?.map((a) => (a.id === id ? { ...a, ...change } : a)),
      );
      return { previous };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(['accounts', 'overview'], ctx.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['accounts'] }),
  });
}
