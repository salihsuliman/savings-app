-- Phase 1: core schema. Seven user-owned tables, RLS, triggers, views and period functions.
-- Money is numeric(14,2). Normalised transaction amounts: negative = money out.

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  user_id uuid generated always as (id) stored,
  display_name text,
  budget_period_start_day smallint not null default 1
    check (budget_period_start_day between 1 and 28),
  timezone text not null default 'Europe/London',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.bank_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endute_connection_id text not null unique,
  institution text not null,
  status text not null default 'linked'
    check (status in ('linked', 'expired', 'suspended', 'needs_reconnecting')),
  consent_renewal_due timestamptz,
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  connection_id uuid,
  endute_account_id text not null unique,
  institution text not null,
  name text not null,
  kind text not null check (kind in ('current', 'credit_card', 'savings')),
  currency char(3) not null default 'GBP',
  balance numeric(14, 2),
  balance_fetched_at timestamptz,
  last_synced_at timestamptz,
  amount_sign smallint not null default 1 check (amount_sign in (1, -1)),
  is_hidden boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (connection_id, user_id)
    references public.bank_connections (id, user_id) on delete set null (connection_id)
);

create table public.pockets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  emoji text,
  color text,
  description text check (description is null or length(description) <= 140),
  kind text not null default 'spending' check (kind in ('spending', 'savings')),
  monthly_budget numeric(14, 2) check (monthly_budget is null or monthly_budget >= 0),
  target_amount numeric(14, 2) check (target_amount is null or target_amount > 0),
  linked_account_id uuid,
  is_system boolean not null default false,
  sort_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (linked_account_id, user_id)
    references public.accounts (id, user_id) on delete set null (linked_account_id),
  check (not is_system or kind = 'spending')
);

-- One system pocket (Other) per user; live pocket names unique per user.
create unique index pockets_one_system_per_user on public.pockets (user_id) where is_system;
create unique index pockets_live_name_per_user
  on public.pockets (user_id, lower(name)) where archived_at is null;

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endute_transaction_id text not null unique,
  account_id uuid not null,
  booking_date date not null,
  value_date date,
  amount numeric(14, 2) not null,
  raw_amount numeric(14, 2) not null,
  currency char(3) not null default 'GBP',
  description text,
  counterparty text,
  merchant_name text,
  endute_category text,
  brand_domain text,
  mcc text,
  is_pending boolean not null default false,
  kind text not null check (kind in ('spend', 'income', 'transfer', 'refund')),
  pocket_id uuid,
  category_source text not null default 'none'
    check (category_source in ('ai', 'rule', 'manual', 'none')),
  ai_confidence numeric(4, 3) check (ai_confidence is null or ai_confidence between 0 and 1),
  categorised_at timestamptz,
  raw jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (account_id, user_id)
    references public.accounts (id, user_id) on delete cascade,
  foreign key (pocket_id, user_id)
    references public.pockets (id, user_id) on delete set null (pocket_id),
  -- Only spending gets a pocket.
  check (pocket_id is null or kind = 'spend')
);

create index transactions_user_booking on public.transactions (user_id, booking_date desc);
create index transactions_pocket_booking on public.transactions (pocket_id, booking_date);
create index transactions_account_booking on public.transactions (account_id, booking_date desc);

create table public.merchant_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  match_key text not null check (length(match_key) > 0),
  pocket_id uuid not null,
  source text not null check (source in ('manual', 'ai_confirmed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, match_key),
  foreign key (pocket_id, user_id)
    references public.pockets (id, user_id) on delete cascade
);

create table public.sync_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  trigger text not null check (trigger in ('cron', 'webhook', 'manual')),
  status text not null default 'running'
    check (status in ('running', 'succeeded', 'partial', 'failed', 'not_configured')),
  accounts_synced integer not null default 0,
  transactions_upserted integer not null default 0,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index sync_runs_user_started on public.sync_runs (user_id, started_at desc);

-- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array['profiles','bank_connections','accounts','pockets','transactions','merchant_rules','sync_runs']
  loop
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Pocket rules: the system pocket (Other) can't be deleted, archived or demoted.
-- Deleting a normal pocket moves its transactions to Other.
-- ---------------------------------------------------------------------------

create or replace function public.guard_pocket_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.is_system and (not new.is_system or new.archived_at is not null or new.kind <> 'spending') then
    raise exception 'The Other pocket cannot be archived or changed into a normal pocket';
  end if;
  if not old.is_system and new.is_system then
    raise exception 'Only the app can create the Other pocket';
  end if;
  return new;
end;
$$;

create trigger guard_pocket_update before update on public.pockets
  for each row execute function public.guard_pocket_update();

create or replace function public.guard_pocket_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Clients can't mint system pockets; the new-user trigger runs as the table owner.
  if new.is_system and current_user in ('authenticated', 'anon') then
    raise exception 'Only the app can create the Other pocket';
  end if;
  return new;
end;
$$;

create trigger guard_pocket_insert before insert on public.pockets
  for each row execute function public.guard_pocket_insert();

create or replace function public.move_to_other_on_pocket_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare other_id uuid;
begin
  if old.is_system then
    -- Allowed only when the whole user is being deleted (cascade from auth.users).
    if exists (select 1 from auth.users where id = old.user_id) then
      raise exception 'The Other pocket cannot be deleted';
    end if;
    return old;
  end if;

  select id into other_id from public.pockets where user_id = old.user_id and is_system;
  update public.transactions
     set pocket_id = other_id, category_source = 'none', ai_confidence = null, categorised_at = now()
   where pocket_id = old.id;
  return old;
end;
$$;

create trigger move_to_other_on_pocket_delete before delete on public.pockets
  for each row execute function public.move_to_other_on_pocket_delete();

-- ---------------------------------------------------------------------------
-- New user: profile row and the system Other pocket.
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  insert into public.pockets (user_id, name, emoji, color, kind, is_system, sort_order, description)
  values (new.id, 'Other', '📦', 'slate', 'spending', true, 10000,
          'Anything that does not fit another pocket');
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Budget periods. A period starts on budget_period_start_day (1 = calendar month).
-- ---------------------------------------------------------------------------

create or replace function public.period_bounds(p_start_day integer, p_on date)
returns table (period_start date, period_end date)
language sql
immutable
set search_path = ''
as $$
  with anchor as (
    select case
      when extract(day from p_on)::int >= p_start_day
        then make_date(extract(year from p_on)::int, extract(month from p_on)::int, p_start_day)
      else (make_date(extract(year from p_on)::int, extract(month from p_on)::int, p_start_day)
            - interval '1 month')::date
    end as s
  )
  select s, (s + interval '1 month' - interval '1 day')::date from anchor;
$$;

-- The current period for the signed-in user, in their timezone.
create or replace function public.current_period()
returns table (period_start date, period_end date)
language sql
stable
security invoker
set search_path = ''
as $$
  select b.period_start, b.period_end
  from public.profiles p
  cross join lateral public.period_bounds(
    p.budget_period_start_day,
    (now() at time zone p.timezone)::date
  ) b
  where p.id = (select auth.uid());
$$;

-- Spent, remaining and % used per spending pocket. Runs as the caller, so RLS applies.
create or replace function public.pocket_period_summary(period_start date, period_end date)
returns table (
  pocket_id uuid,
  name text,
  emoji text,
  color text,
  is_system boolean,
  sort_order integer,
  monthly_budget numeric,
  spent numeric,
  remaining numeric,
  pct_used numeric,
  is_over boolean,
  transaction_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    p.id,
    p.name,
    p.emoji,
    p.color,
    p.is_system,
    p.sort_order,
    p.monthly_budget,
    coalesce(s.spent, 0)::numeric(14, 2),
    case when p.monthly_budget is null then null
         else (p.monthly_budget - coalesce(s.spent, 0))::numeric(14, 2) end,
    case when p.monthly_budget is null or p.monthly_budget = 0 then null
         else round(coalesce(s.spent, 0) / p.monthly_budget * 100, 1) end,
    coalesce(p.monthly_budget is not null and coalesce(s.spent, 0) > p.monthly_budget, false),
    coalesce(s.n, 0)
  from public.pockets p
  left join lateral (
    select -sum(t.amount) as spent, count(*) as n
    from public.transactions t
    where t.pocket_id = p.id
      and t.kind = 'spend'
      and t.booking_date between pocket_period_summary.period_start and pocket_period_summary.period_end
  ) s on true
  where p.kind = 'spending'
    and (p.archived_at is null or coalesce(s.n, 0) > 0)
  order by p.sort_order, p.name;
$$;

-- Home screen: debit balances, and credit card spend this period.
create or replace view public.account_overview
with (security_invoker = true)
as
select
  a.id,
  a.user_id,
  a.name,
  a.institution,
  a.kind,
  a.currency,
  a.balance,
  a.balance_fetched_at,
  a.last_synced_at,
  a.sort_order,
  cp.period_start,
  cp.period_end,
  coalesce((
    select -sum(t.amount)
    from public.transactions t
    where t.account_id = a.id
      and t.kind = 'spend'
      and t.booking_date between cp.period_start and cp.period_end
  ), 0)::numeric(14, 2) as spent_this_period
from public.accounts a
join public.profiles pr on pr.id = a.user_id
cross join lateral public.period_bounds(
  pr.budget_period_start_day, (now() at time zone pr.timezone)::date
) cp
where not a.is_hidden;

-- ---------------------------------------------------------------------------
-- Row Level Security. Edge Functions use the service role, which bypasses RLS.
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.bank_connections enable row level security;
alter table public.accounts enable row level security;
alter table public.pockets enable row level security;
alter table public.transactions enable row level security;
alter table public.merchant_rules enable row level security;
alter table public.sync_runs enable row level security;

-- Nothing is readable without signing in.
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke execute on functions from anon;

-- Read access: own rows only.
create policy "own rows" on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "own rows" on public.bank_connections for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own rows" on public.accounts for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own rows" on public.pockets for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own rows" on public.transactions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own rows" on public.merchant_rules for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own rows" on public.sync_runs for select to authenticated
  using (user_id = (select auth.uid()));

-- Writes from the app. Bank data (connections, sync runs, new accounts and transactions)
-- is written only by Edge Functions.
create policy "update own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "update own" on public.accounts for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "update own" on public.transactions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "insert own" on public.pockets for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "update own" on public.pockets for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own" on public.pockets for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "insert own" on public.merchant_rules for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "update own" on public.merchant_rules for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own" on public.merchant_rules for delete to authenticated
  using (user_id = (select auth.uid()));

-- Explicit grants: never rely on platform default privileges. RLS still filters every row.
grant usage on schema public to authenticated, service_role;
grant select on public.profiles, public.bank_connections, public.accounts, public.pockets,
  public.transactions, public.merchant_rules, public.sync_runs, public.account_overview
  to authenticated;
grant insert, delete on public.pockets, public.merchant_rules to authenticated;
grant execute on function public.period_bounds(integer, date), public.current_period(),
  public.pocket_period_summary(date, date) to authenticated;
-- Edge Functions (sync, categorisation) write bank data as service_role.
grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Column-level limits on what the app may change.
revoke insert, update, delete on public.profiles, public.bank_connections, public.accounts,
  public.transactions, public.sync_runs from authenticated;
grant update (display_name, budget_period_start_day, timezone) on public.profiles to authenticated;
grant update (is_hidden, sort_order, amount_sign) on public.accounts to authenticated;
grant update (pocket_id, category_source, ai_confidence, categorised_at) on public.transactions
  to authenticated;
-- Column revokes don't override a table-wide grant, so revoke UPDATE and re-grant columns.
revoke update on public.pockets, public.merchant_rules from authenticated;
grant update (name, emoji, color, description, kind, monthly_budget, target_amount,
  linked_account_id, sort_order, archived_at) on public.pockets to authenticated;
grant update (match_key, pocket_id, source) on public.merchant_rules to authenticated;
