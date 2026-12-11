-- Phase 6: savings buckets. A bucket (a pocket with kind 'savings') gets its progress from a
-- linked account's balance, or from money the user logs by hand. No money is ever moved.

-- Two buckets on one account would each count the whole balance.
create unique index pockets_one_bucket_per_account on public.pockets (linked_account_id)
  where kind = 'savings' and linked_account_id is not null and archived_at is null;

create table public.savings_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pocket_id uuid not null,
  -- Positive = put in, negative = taken out.
  amount numeric(14, 2) not null check (amount <> 0),
  entry_date date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (pocket_id, user_id) references public.pockets (id, user_id) on delete cascade
);
create index savings_entries_pocket on public.savings_entries (pocket_id, entry_date desc);

create trigger set_updated_at before update on public.savings_entries
  for each row execute function public.set_updated_at();

alter table public.savings_entries enable row level security;
create policy "own rows" on public.savings_entries for select to authenticated
  using (user_id = (select auth.uid()));
create policy "insert own" on public.savings_entries for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.pockets p where p.id = pocket_id and p.kind = 'savings')
  );
create policy "delete own" on public.savings_entries for delete to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.savings_entries from anon, authenticated;
grant select, insert, delete on public.savings_entries to authenticated;
grant all on public.savings_entries to service_role;

-- Each live bucket: how much is saved, and the pace over the last 90 days as an amount per
-- month. The pace is null until there are 14 days of history to judge it by.
create or replace function public.savings_summary()
returns table (pocket_id uuid, saved numeric, per_month numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  with bucket as (
    select p.id, p.linked_account_id, greatest(coalesce(a.balance, 0), 0) as balance
    from public.pockets p
    left join public.accounts a on a.id = p.linked_account_id
    where p.kind = 'savings' and p.archived_at is null and p.user_id = (select auth.uid())
  ), movement as (
    select b.id, t.booking_date as d, t.amount
    from bucket b
    join public.transactions t on t.account_id = b.linked_account_id and not t.is_pending
    union all
    select b.id, e.entry_date, e.amount
    from bucket b
    join public.savings_entries e on e.pocket_id = b.id
    where b.linked_account_id is null
  ), first_day as (
    select id, min(d) as d from movement group by id
  ), recent as (
    select f.id, least(current_date - f.d, 90) as days,
      -- What was already there on day one is a starting point, not a pace.
      coalesce(sum(m.amount) filter (where m.d > f.d and m.d > current_date - 90), 0) as total
    from first_day f
    join movement m on m.id = f.id
    group by f.id, f.d
  )
  select
    b.id,
    (case when b.linked_account_id is not null then b.balance
      else coalesce((select sum(e.amount) from public.savings_entries e where e.pocket_id = b.id), 0)
    end)::numeric(14, 2),
    case when r.days >= 14 then round(r.total / r.days * 365.25 / 12, 2) end
  from bucket b
  left join recent r on r.id = b.id;
$$;
revoke execute on function public.savings_summary() from public, anon;
grant execute on function public.savings_summary() to authenticated;
