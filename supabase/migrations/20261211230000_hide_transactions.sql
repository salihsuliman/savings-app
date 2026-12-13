-- Requested 11 Dec 2026: hide a transaction, and every future one like it. Hidden transactions
-- stay in the database but leave every list and every total. Account balances come from the bank,
-- so they don't change.

alter table public.transactions add column hidden boolean not null default false;
grant update (hidden) on public.transactions to authenticated;
create index transactions_hidden on public.transactions (user_id, booking_date desc) where hidden;

-- "Every time": like merchant_rules, matched on the merchant and the kind of transaction.
create table public.hide_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  match_key text not null check (length(match_key) > 0),
  kind text not null check (kind in ('spend', 'income', 'transfer', 'refund')),
  created_at timestamptz not null default now(),
  unique (user_id, match_key, kind)
);
alter table public.hide_rules enable row level security;
create policy "own rows" on public.hide_rules for select to authenticated
  using (user_id = (select auth.uid()));
create policy "insert own" on public.hide_rules for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "delete own" on public.hide_rules for delete to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.hide_rules from anon, authenticated;
grant select, insert, delete on public.hide_rules to authenticated;
grant all on public.hide_rules to service_role;

-- Hides a row as it arrives, or when a sync works out it's a different kind. A row whose kind
-- hasn't changed is left alone, so one the user brought back stays back.
create or replace function public.hide_matching()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.kind = new.kind then
    return new;
  end if;
  new.hidden = exists (
    select 1 from public.hide_rules h
    where h.user_id = new.user_id and h.kind = new.kind
      -- Generated columns aren't computed yet in a BEFORE trigger.
      and h.match_key = public.merchant_key(new.merchant_name, new.counterparty, new.description)
  );
  return new;
end;
$$;
create trigger hide_matching before insert or update of kind on public.transactions
  for each row when (not new.hidden)
  execute function public.hide_matching();

-- How many others "also hide past ones" would hide.
create or replace function public.hide_match_count(p_transaction_id uuid)
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select count(*)::int
  from public.transactions t
  join public.transactions o
    on o.user_id = t.user_id and o.merchant_key = t.merchant_key and o.kind = t.kind
  where t.id = p_transaction_id and t.user_id = (select auth.uid())
    and o.id <> t.id and not o.hidden;
$$;

-- Returns how many others were hidden too.
create or replace function public.hide_transaction(
  p_transaction_id uuid,
  p_every_time boolean default false,
  p_include_past boolean default false
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_tx record;
  n integer := 0;
begin
  select id, user_id, kind, merchant_key into v_tx
  from public.transactions
  where id = p_transaction_id and user_id = (select auth.uid());
  if not found then
    raise exception 'transaction_not_found';
  end if;

  update public.transactions set hidden = true where id = v_tx.id;

  if p_every_time and v_tx.merchant_key is not null then
    insert into public.hide_rules (user_id, match_key, kind)
    values (v_tx.user_id, v_tx.merchant_key, v_tx.kind)
    on conflict (user_id, match_key, kind) do nothing;

    if p_include_past then
      update public.transactions set hidden = true
       where user_id = v_tx.user_id and merchant_key = v_tx.merchant_key and kind = v_tx.kind
         and id <> v_tx.id and not hidden;
      get diagnostics n = row_count;
    end if;
  end if;
  return n;
end;
$$;

-- Brings one back; or with p_all, every one like it, and stops hiding new ones. Returns how many
-- others came back.
create or replace function public.unhide_transaction(p_transaction_id uuid, p_all boolean default false)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_tx record;
  n integer := 0;
begin
  select id, user_id, kind, merchant_key into v_tx
  from public.transactions
  where id = p_transaction_id and user_id = (select auth.uid());
  if not found then
    raise exception 'transaction_not_found';
  end if;

  update public.transactions set hidden = false where id = v_tx.id;

  if p_all and v_tx.merchant_key is not null then
    delete from public.hide_rules
     where user_id = v_tx.user_id and match_key = v_tx.merchant_key and kind = v_tx.kind;
    update public.transactions set hidden = false
     where user_id = v_tx.user_id and merchant_key = v_tx.merchant_key and kind = v_tx.kind
       and id <> v_tx.id and hidden;
    get diagnostics n = row_count;
  end if;
  return n;
end;
$$;

revoke execute on function public.hide_match_count(uuid),
  public.hide_transaction(uuid, boolean, boolean), public.unhide_transaction(uuid, boolean)
  from public, anon;
grant execute on function public.hide_match_count(uuid),
  public.hide_transaction(uuid, boolean, boolean), public.unhide_transaction(uuid, boolean)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Totals, as before but without hidden transactions.
-- ---------------------------------------------------------------------------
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
      and not t.hidden
      and t.booking_date between pocket_period_summary.period_start and pocket_period_summary.period_end
  ) s on true
  where p.kind = 'spending'
    and (p.archived_at is null or coalesce(s.n, 0) > 0)
  order by p.sort_order, p.name;
$$;

create or replace function public.spending_total(period_start date, period_end date)
returns numeric
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(-sum(t.amount), 0)::numeric(14, 2)
  from public.transactions t
  join public.pockets p on p.id = t.pocket_id
  where p.kind = 'spending' and p.in_total and not t.hidden
    and t.booking_date between spending_total.period_start and spending_total.period_end;
$$;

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
      and not t.hidden
      and t.booking_date between cp.period_start and cp.period_end
  ), 0)::numeric(14, 2) as spent_this_period,
  a.is_hidden,
  a.hide_amount
from public.accounts a
join public.profiles pr on pr.id = a.user_id
cross join lateral public.period_bounds(
  pr.budget_period_start_day, (now() at time zone pr.timezone)::date
) cp;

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
  ), by_hand as (
    select b.id, e.entry_date as d, e.amount
    from bucket b
    join public.savings_entries e on e.pocket_id = b.id
    where b.linked_account_id is null
    union all
    select b.id, t.booking_date, -t.amount
    from bucket b
    join public.transactions t on t.pocket_id = b.id and not t.hidden
    where b.linked_account_id is null
  ), movement as (
    select b.id, t.booking_date as d, t.amount
    from bucket b
    join public.transactions t on t.account_id = b.linked_account_id and not t.is_pending
    union all
    select id, d, amount from by_hand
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
      else coalesce((select sum(h.amount) from by_hand h where h.id = b.id), 0)
    end)::numeric(14, 2),
    case when r.days >= 14 then round(r.total / r.days * 365.25 / 12, 2) end
  from bucket b
  left join recent r on r.id = b.id;
$$;

-- ---------------------------------------------------------------------------
-- Sync, as before, except a pending payment the user hid stays hidden when it clears.
-- ---------------------------------------------------------------------------
create or replace function public.upsert_endute_transactions(
  p_user_id uuid,
  p_account_id uuid,
  p_rows jsonb,
  p_replace_pending boolean default true
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  n integer;
  v_choices jsonb := '[]'::jsonb;
  v_choice jsonb;
begin
  if p_replace_pending then
    with gone as (
      delete from public.transactions
      where account_id = p_account_id and user_id = p_user_id and is_pending
        and endute_transaction_id not in (
          select r->>'endute_transaction_id' from jsonb_array_elements(p_rows) r
        )
      returning merchant_key, amount, booking_date, pocket_id, category_source, hidden
    )
    select coalesce(jsonb_agg(to_jsonb(gone)), '[]'::jsonb) into v_choices
    from gone where category_source = 'manual' or hidden;
  end if;

  insert into public.transactions as t (
    user_id, account_id, endute_transaction_id, booking_date, value_date, amount, raw_amount,
    currency, description, counterparty, merchant_name, endute_category, brand_domain, mcc,
    is_pending, kind, upstream_transaction_id, bank_transaction_code, enrichment_confidence,
    is_sandbox, raw
  )
  select
    p_user_id, p_account_id, r->>'endute_transaction_id', (r->>'booking_date')::date,
    (r->>'value_date')::date, (r->>'amount')::numeric, (r->>'raw_amount')::numeric,
    r->>'currency', r->>'description', r->>'counterparty', r->>'merchant_name',
    r->>'endute_category', r->>'brand_domain', r->>'mcc', (r->>'is_pending')::boolean,
    r->>'kind', r->>'upstream_transaction_id', r->>'bank_transaction_code',
    (r->>'enrichment_confidence')::numeric, coalesce((r->>'is_sandbox')::boolean, false), r->'raw'
  from jsonb_array_elements(p_rows) r
  on conflict (endute_transaction_id) do update set
    booking_date = excluded.booking_date,
    value_date = excluded.value_date,
    amount = excluded.amount,
    raw_amount = excluded.raw_amount,
    currency = excluded.currency,
    description = excluded.description,
    counterparty = excluded.counterparty,
    merchant_name = excluded.merchant_name,
    endute_category = excluded.endute_category,
    brand_domain = excluded.brand_domain,
    mcc = excluded.mcc,
    is_pending = excluded.is_pending,
    kind = excluded.kind,
    upstream_transaction_id = excluded.upstream_transaction_id,
    bank_transaction_code = excluded.bank_transaction_code,
    enrichment_confidence = excluded.enrichment_confidence,
    is_sandbox = excluded.is_sandbox,
    raw = excluded.raw,
    pocket_id = case when excluded.kind in ('spend', t.kind) or t.category_source = 'manual' then t.pocket_id end,
    category_source = case when excluded.kind in ('spend', t.kind) or t.category_source = 'manual' then t.category_source else 'none' end,
    ai_confidence = case when excluded.kind in ('spend', t.kind) or t.category_source = 'manual' then t.ai_confidence end
  where t.user_id = p_user_id;

  get diagnostics n = row_count;

  for v_choice in select * from jsonb_array_elements(v_choices) loop
    update public.transactions
       set pocket_id = case when v_choice->>'category_source' = 'manual' then (v_choice->>'pocket_id')::uuid else pocket_id end,
           category_source = case when v_choice->>'category_source' = 'manual' then 'manual' else category_source end,
           ai_confidence = null,
           hidden = hidden or (v_choice->>'hidden')::boolean
     where id = (
       select id from public.transactions
       where user_id = p_user_id and account_id = p_account_id
         and category_source <> 'manual'
         and created_at = now() -- inserted by this call: now() is fixed per database transaction
         and merchant_key = v_choice->>'merchant_key'
         and amount = (v_choice->>'amount')::numeric
         and abs(booking_date - (v_choice->>'booking_date')::date) <= 7
       order by abs(booking_date - (v_choice->>'booking_date')::date)
       limit 1
     );
  end loop;

  return n;
end;
$$;
