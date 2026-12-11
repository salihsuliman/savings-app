-- Requested 11 Dec 2026:
--  1. any transaction can go in a pocket or a hand-tracked savings bucket, transfers included;
--  2. each pocket can be left out of "You spent";
--  3. each account card can be hidden from Home, or shown without its amount.

alter table public.pockets add column in_total boolean not null default true;
comment on column public.pockets.in_total is 'Whether this pocket counts towards "You spent".';
grant update (in_total) on public.pockets to authenticated;

alter table public.accounts add column hide_amount boolean not null default false;
grant update (hide_amount) on public.accounts to authenticated;

-- ---------------------------------------------------------------------------
-- Any kind of transaction may have a pocket. Only spending is sorted into one by itself.
-- ---------------------------------------------------------------------------
alter table public.transactions drop constraint transactions_check;

-- A rule applies to the kind of transaction it was made from: "every time" for a transfer to
-- Sam doesn't catch money Sam sends back.
alter table public.merchant_rules
  add column kind text not null default 'spend'
    check (kind in ('spend', 'income', 'transfer', 'refund')),
  drop constraint merchant_rules_user_id_match_key_key,
  add constraint merchant_rules_user_id_match_key_kind_key unique (user_id, match_key, kind);

-- Spending pockets, and savings buckets the user tracks by hand. A bucket that follows an
-- account's balance already includes every transfer into it.
create or replace function public.can_hold_transactions(p public.pockets)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p.archived_at is null
    and (p.kind = 'spending' or (p.kind = 'savings' and p.linked_account_id is null));
$$;
revoke execute on function public.can_hold_transactions(public.pockets) from public, anon;
grant execute on function public.can_hold_transactions(public.pockets) to authenticated, service_role;

create or replace function public.sort_new_spend()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  -- Generated columns aren't computed yet in a BEFORE trigger.
  v_key text := public.merchant_key(new.merchant_name, new.counterparty, new.description);
  v_pocket uuid;
begin
  select r.pocket_id into v_pocket
  from public.merchant_rules r
  join public.pockets p on p.id = r.pocket_id
  where r.user_id = new.user_id and r.match_key = v_key and r.kind = new.kind
    and public.can_hold_transactions(p);

  if v_pocket is not null then
    new.category_source = 'rule';
  elsif new.kind = 'spend' then
    select id into v_pocket from public.pockets where user_id = new.user_id and is_system;
    new.category_source = 'none';
  else
    -- Transfers and money in stay out of pockets unless the user says otherwise.
    new.category_source = 'none';
    return new;
  end if;

  new.pocket_id = v_pocket;
  new.ai_confidence = null;
  new.categorised_at = now();
  return new;
end;
$$;

-- 'manual' with no pocket means the user took it out: leave it out.
drop trigger sort_new_spend on public.transactions;
create trigger sort_new_spend before insert or update of kind, pocket_id on public.transactions
  for each row when (
    new.pocket_id is null and (new.kind = 'spend' or new.category_source <> 'manual')
  )
  execute function public.sort_new_spend();

-- Deleting a pocket: spending goes to Other, anything else just loses its pocket.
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
     set pocket_id = case when kind = 'spend' then other_id end,
         category_source = 'none', ai_confidence = null, categorised_at = now()
   where pocket_id = old.id;
  return old;
end;
$$;

-- ---------------------------------------------------------------------------
-- Moving. p_pocket_id null takes a transaction out of its pocket (not for spending, which
-- always has one).
-- ---------------------------------------------------------------------------
create or replace function public.merchant_match_count(p_transaction_id uuid, p_pocket_id uuid)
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
  where t.id = p_transaction_id
    and t.user_id = (select auth.uid())
    and o.id <> t.id
    and o.category_source <> 'manual'
    and o.pocket_id is distinct from p_pocket_id;
$$;

create or replace function public.move_transaction(
  p_transaction_id uuid,
  p_pocket_id uuid,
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

  if p_pocket_id is null then
    if v_tx.kind = 'spend' then
      raise exception 'spending_needs_a_pocket';
    end if;
  elsif not exists (
    select 1 from public.pockets p
    where p.id = p_pocket_id and p.user_id = v_tx.user_id and public.can_hold_transactions(p)
  ) then
    raise exception 'pocket_not_available';
  end if;

  update public.transactions
     set pocket_id = p_pocket_id, category_source = 'manual', ai_confidence = null, categorised_at = now()
   where id = v_tx.id;

  if p_pocket_id is not null and p_every_time and v_tx.merchant_key is not null then
    insert into public.merchant_rules (user_id, match_key, kind, pocket_id, source)
    values (v_tx.user_id, v_tx.merchant_key, v_tx.kind, p_pocket_id, 'manual')
    on conflict (user_id, match_key, kind) do update
      set pocket_id = excluded.pocket_id, source = excluded.source;

    if p_include_past then
      update public.transactions
         set pocket_id = p_pocket_id, category_source = 'rule', ai_confidence = null, categorised_at = now()
       where user_id = v_tx.user_id
         and merchant_key = v_tx.merchant_key
         and kind = v_tx.kind
         and id <> v_tx.id
         and category_source <> 'manual'
         and pocket_id is distinct from p_pocket_id;
      get diagnostics n = row_count;
    end if;
  end if;
  return n;
end;
$$;

drop index public.transactions_user_merchant;
create index transactions_user_merchant on public.transactions (user_id, merchant_key);

-- ---------------------------------------------------------------------------
-- Totals
-- ---------------------------------------------------------------------------

-- A pocket's spending is everything in it: money out, less anything that came back.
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
      and t.booking_date between pocket_period_summary.period_start and pocket_period_summary.period_end
  ) s on true
  where p.kind = 'spending'
    and (p.archived_at is null or coalesce(s.n, 0) > 0)
  order by p.sort_order, p.name;
$$;

-- "You spent": everything in pockets that count, whichever card it was on. Savings buckets
-- never count.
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
  where p.kind = 'spending' and p.in_total
    and t.booking_date between spending_total.period_start and spending_total.period_end;
$$;
revoke execute on function public.spending_total(date, date) from public, anon;
grant execute on function public.spending_total(date, date) to authenticated;

-- Hidden accounts are now listed too, with their settings: Home hides the cards, while filters
-- and the Customise screen still need them.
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
  ), 0)::numeric(14, 2) as spent_this_period,
  a.is_hidden,
  a.hide_amount
from public.accounts a
join public.profiles pr on pr.id = a.user_id
cross join lateral public.period_bounds(
  pr.budget_period_start_day, (now() at time zone pr.timezone)::date
) cp;

-- Savings: transactions moved into a hand-tracked bucket count as money put in.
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
    join public.transactions t on t.pocket_id = b.id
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
-- Sync: as before, except a row keeps its pocket if the user put it there or its kind hasn't
-- changed. (Before, every sync took transfers back out.)
-- ---------------------------------------------------------------------------
create or replace function public.set_transaction_kinds(p_user_id uuid, p_changes jsonb)
returns integer
language sql
security invoker
set search_path = ''
as $$
  with c as (
    select (e->>'id')::uuid as id, e->>'kind' as kind from jsonb_array_elements(p_changes) e
  ), u as (
    update public.transactions t set
      kind = c.kind,
      pocket_id = case when c.kind = 'spend' or t.category_source = 'manual' then t.pocket_id end,
      category_source = case when c.kind = 'spend' or t.category_source = 'manual' then t.category_source else 'none' end,
      ai_confidence = case when c.kind = 'spend' or t.category_source = 'manual' then t.ai_confidence end
    from c
    where t.id = c.id and t.user_id = p_user_id and t.kind <> c.kind
    returning 1
  )
  select count(*)::int from u;
$$;

create or replace function public.resign_account_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.transactions t
     set amount = t.raw_amount * new.amount_sign,
         kind = k.kind,
         pocket_id = case when k.kind in ('spend', t.kind) or t.category_source = 'manual' then t.pocket_id end,
         category_source = case when k.kind in ('spend', t.kind) or t.category_source = 'manual' then t.category_source else 'none' end,
         ai_confidence = case when k.kind in ('spend', t.kind) or t.category_source = 'manual' then t.ai_confidence end
    from (
      select id, case
        when kind = 'transfer' then 'transfer'
        when raw_amount * new.amount_sign < 0 then 'spend'
        when new.kind = 'credit_card' then 'refund'
        else 'income' end as kind
      from public.transactions
      where account_id = new.id
    ) k
   where t.id = k.id;
  return null;
end;
$$;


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
      returning merchant_key, amount, booking_date, pocket_id, category_source
    )
    select coalesce(jsonb_agg(to_jsonb(gone)), '[]'::jsonb) into v_choices
    from gone where category_source = 'manual';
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
       set pocket_id = (v_choice->>'pocket_id')::uuid, category_source = 'manual', ai_confidence = null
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
