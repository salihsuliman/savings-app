-- Requested 13 Dec 2026: rename a transaction (and every one like it), and a breakdown of what a
-- pocket's spending is made of.

alter table public.transactions
  add column display_name text check (display_name is null or length(btrim(display_name)) between 1 and 60);
comment on column public.transactions.display_name is 'The user''s own name for it, shown instead of the bank''s.';
grant update (display_name) on public.transactions to authenticated;

-- "Every time": like merchant_rules, matched on the bank's name and the kind of transaction.
create table public.rename_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  match_key text not null check (length(match_key) > 0),
  kind text not null check (kind in ('spend', 'income', 'transfer', 'refund')),
  name text not null check (length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (user_id, match_key, kind)
);
alter table public.rename_rules enable row level security;
create policy "own rows" on public.rename_rules for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.rename_rules from anon, authenticated;
grant select on public.rename_rules to authenticated;
grant all on public.rename_rules to service_role;

-- Names a row as it arrives, or when a sync works out it's a different kind.
create or replace function public.name_matching()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.kind = new.kind then
    return new;
  end if;
  select r.name into new.display_name
  from public.rename_rules r
  where r.user_id = new.user_id and r.kind = new.kind
    -- Generated columns aren't computed yet in a BEFORE trigger.
    and r.match_key = public.merchant_key(new.merchant_name, new.counterparty, new.description);
  return new;
end;
$$;
create trigger name_matching before insert or update of kind on public.transactions
  for each row when (new.display_name is null)
  execute function public.name_matching();

-- Others with the same bank name and kind: what "rename the ones already here" would change.
create or replace function public.rename_match_count(p_transaction_id uuid)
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
  where t.id = p_transaction_id and t.user_id = (select auth.uid()) and o.id <> t.id;
$$;

-- Gives it a name, or with p_name null goes back to the bank's. Every time saves (or with null,
-- removes) the rule; past also changes the others already here. Returns how many others changed.
-- Definer, to write rename_rules; it checks the caller owns the transaction first.
create or replace function public.rename_transaction(
  p_transaction_id uuid,
  p_name text,
  p_every_time boolean default false,
  p_include_past boolean default false
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx record;
  v_name text := nullif(btrim(p_name), '');
  n integer := 0;
begin
  select id, user_id, kind, merchant_key into v_tx
  from public.transactions
  where id = p_transaction_id and user_id = (select auth.uid());
  if not found then
    raise exception 'transaction_not_found';
  end if;
  if v_name is not null and length(v_name) > 60 then
    raise exception 'name_too_long';
  end if;

  update public.transactions set display_name = v_name where id = v_tx.id;

  if p_every_time and v_tx.merchant_key is not null then
    if v_name is null then
      delete from public.rename_rules
       where user_id = v_tx.user_id and match_key = v_tx.merchant_key and kind = v_tx.kind;
    else
      insert into public.rename_rules (user_id, match_key, kind, name)
      values (v_tx.user_id, v_tx.merchant_key, v_tx.kind, v_name)
      on conflict (user_id, match_key, kind) do update set name = excluded.name;
    end if;

    if p_include_past then
      update public.transactions set display_name = v_name
       where user_id = v_tx.user_id and merchant_key = v_tx.merchant_key and kind = v_tx.kind
         and id <> v_tx.id and display_name is distinct from v_name;
      get diagnostics n = row_count;
    end if;
  end if;
  return n;
end;
$$;

-- What a pocket's spending is made of: one line per name, the user's own names first, biggest
-- first. Hidden transactions are left out, as everywhere.
create or replace function public.pocket_breakdown(p_pocket_id uuid, p_from date, p_to date)
returns table (name text, spent numeric, transactions bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  with t as (
    select coalesce(display_name, merchant_name, counterparty, description, 'Unknown') as label, amount
    from public.transactions
    where pocket_id = p_pocket_id and not hidden and booking_date between p_from and p_to
  )
  select min(label), (-sum(amount))::numeric(14, 2), count(*)
  from t
  group by lower(btrim(label))
  order by 2 desc, 1;
$$;

revoke execute on function public.rename_match_count(uuid),
  public.rename_transaction(uuid, text, boolean, boolean), public.pocket_breakdown(uuid, date, date)
  from public, anon;
grant execute on function public.rename_match_count(uuid),
  public.rename_transaction(uuid, text, boolean, boolean), public.pocket_breakdown(uuid, date, date)
  to authenticated;
