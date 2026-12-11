-- Phase 4: pockets. Merchant rules sort new spending, the user can move any transaction
-- ("every time" or "just this one"), and pockets can be reordered.

-- The app creates pockets without naming the user; RLS still checks the value.
alter table public.pockets alter column user_id set default auth.uid();

-- ---------------------------------------------------------------------------
-- Merchant key: the same normalisation as merchantKey() in functions/_shared/normalise.ts.
-- Both are tested against the same cases; change them together.
-- ---------------------------------------------------------------------------
create or replace function public.merchant_key(p_merchant text, p_counterparty text, p_description text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select nullif(btrim(regexp_replace(
    regexp_replace(
      regexp_replace(
        regexp_replace(lower(coalesce(p_merchant, p_counterparty, p_description)), '\*.*$', ''),
        '[^a-z0-9& ]+', ' ', 'g'),
      '\y(ltd|limited|plc|uk|gb|london|www|com|co)\y', ' ', 'g'),
    '\s+', ' ', 'g')), '');
$$;

revoke execute on function public.merchant_key(text, text, text) from public, anon;
grant execute on function public.merchant_key(text, text, text) to authenticated, service_role;

alter table public.transactions
  add column merchant_key text
    generated always as (public.merchant_key(merchant_name, counterparty, description)) stored;

create index transactions_user_merchant on public.transactions (user_id, merchant_key)
  where kind = 'spend';

-- ---------------------------------------------------------------------------
-- Sorting. Every spend row has a pocket: the merchant rule's, otherwise Other. Runs only
-- when a spend row has no pocket yet, so it never overrides an existing choice.
-- (Phase 5 adds AI for rows left in Other with category_source = 'none'.)
-- ---------------------------------------------------------------------------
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
  where r.user_id = new.user_id and r.match_key = v_key
    and p.archived_at is null and p.kind = 'spending';

  if v_pocket is not null then
    new.category_source = 'rule';
  else
    select id into v_pocket from public.pockets where user_id = new.user_id and is_system;
    new.category_source = 'none';
  end if;

  new.pocket_id = v_pocket;
  new.ai_confidence = null;
  new.categorised_at = now();
  return new;
end;
$$;

create trigger sort_new_spend before insert or update of kind, pocket_id on public.transactions
  for each row when (new.kind = 'spend' and new.pocket_id is null)
  execute function public.sort_new_spend();

-- Rows synced before this migration: touching pocket_id runs the trigger above.
update public.transactions set pocket_id = null where kind = 'spend' and pocket_id is null;

-- ---------------------------------------------------------------------------
-- Moving a transaction. One call, so the move, the rule and the past rows change together.
-- Runs as the caller: RLS and the column grants apply.
-- ---------------------------------------------------------------------------

-- Other transactions from the same merchant that "also move past ones" would change.
-- Ones the user placed by hand are left alone.
create or replace function public.merchant_match_count(p_transaction_id uuid, p_pocket_id uuid)
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select count(*)::int
  from public.transactions t
  join public.transactions o on o.user_id = t.user_id and o.merchant_key = t.merchant_key
  where t.id = p_transaction_id
    and t.user_id = (select auth.uid())
    and o.id <> t.id
    and o.kind = 'spend'
    and o.category_source <> 'manual'
    and o.pocket_id is distinct from p_pocket_id;
$$;

-- Returns how many other transactions moved.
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
  if v_tx.kind <> 'spend' then
    raise exception 'not_spending';
  end if;
  if not exists (
    select 1 from public.pockets
    where id = p_pocket_id and user_id = v_tx.user_id and kind = 'spending' and archived_at is null
  ) then
    raise exception 'pocket_not_available';
  end if;

  update public.transactions
     set pocket_id = p_pocket_id, category_source = 'manual', ai_confidence = null, categorised_at = now()
   where id = v_tx.id;

  if p_every_time and v_tx.merchant_key is not null then
    insert into public.merchant_rules (user_id, match_key, pocket_id, source)
    values (v_tx.user_id, v_tx.merchant_key, p_pocket_id, 'manual')
    on conflict (user_id, match_key) do update set pocket_id = excluded.pocket_id, source = excluded.source;

    if p_include_past then
      update public.transactions
         set pocket_id = p_pocket_id, category_source = 'rule', ai_confidence = null, categorised_at = now()
       where user_id = v_tx.user_id
         and merchant_key = v_tx.merchant_key
         and id <> v_tx.id
         and kind = 'spend'
         and category_source <> 'manual'
         and pocket_id is distinct from p_pocket_id;
      get diagnostics n = row_count;
    end if;
  end if;
  return n;
end;
$$;

-- Saves the order of the user's pockets. Other always stays last.
create or replace function public.reorder_pockets(p_ids uuid[])
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.pockets p
     set sort_order = o.n
    from unnest(p_ids) with ordinality as o (id, n)
   where p.id = o.id and p.user_id = (select auth.uid()) and not p.is_system;
$$;

revoke execute on function public.merchant_match_count(uuid, uuid),
  public.move_transaction(uuid, uuid, boolean, boolean), public.reorder_pockets(uuid[])
  from public, anon;
grant execute on function public.merchant_match_count(uuid, uuid),
  public.move_transaction(uuid, uuid, boolean, boolean), public.reorder_pockets(uuid[])
  to authenticated;

-- ---------------------------------------------------------------------------
-- Correcting an account's sign re-signs its whole history, not just the next sync's window.
-- Definer: the app may change accounts.amount_sign (own row, by RLS) but not amounts.
-- ---------------------------------------------------------------------------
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
         pocket_id = case when k.kind = 'spend' then t.pocket_id end,
         category_source = case when k.kind = 'spend' then t.category_source else 'none' end,
         ai_confidence = case when k.kind = 'spend' then t.ai_confidence end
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

revoke execute on function public.resign_account_history() from public, anon, authenticated;

create trigger resign_account_history after update of amount_sign on public.accounts
  for each row when (old.amount_sign <> new.amount_sign)
  execute function public.resign_account_history();

-- ---------------------------------------------------------------------------
-- Sync writes, as in Phase 2, plus: a pending payment the user moved by hand keeps its
-- pocket when it clears. Endute gives the booked row a new id, so match on the same
-- account, merchant and amount within a week.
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
    pocket_id = case when excluded.kind = 'spend' then t.pocket_id else null end,
    category_source = case when excluded.kind = 'spend' then t.category_source else 'none' end,
    ai_confidence = case when excluded.kind = 'spend' then t.ai_confidence else null end
  where t.user_id = p_user_id;

  get diagnostics n = row_count;

  for v_choice in select * from jsonb_array_elements(v_choices) loop
    update public.transactions
       set pocket_id = (v_choice->>'pocket_id')::uuid, category_source = 'manual', ai_confidence = null
     where id = (
       select id from public.transactions
       where user_id = p_user_id and account_id = p_account_id
         and kind = 'spend' and category_source <> 'manual'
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
