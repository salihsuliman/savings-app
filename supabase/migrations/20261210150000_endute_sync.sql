-- Phase 2: align with the Endute Connect API, add sync plumbing, schedule the 2-hourly sync.

-- ---------------------------------------------------------------------------
-- Connections: Endute's documented status values, and its consent expiry.
-- ---------------------------------------------------------------------------
alter table public.bank_connections drop constraint bank_connections_status_check;
alter table public.bank_connections
  add constraint bank_connections_status_check
    check (status in ('linked', 'awaiting_auth', 'rejected', 'suspended', 'expired', 'error', 'initiated')),
  add column expires_at timestamptz,
  add column is_sandbox boolean not null default false;

comment on column public.bank_connections.consent_renewal_due is
  'Earliest consent_renewal_due of this connection''s accounts (Endute reports it per account).';

-- ---------------------------------------------------------------------------
-- Accounts: Endute metadata. Loans, investments and unknown types are kept but hidden.
-- ---------------------------------------------------------------------------
alter table public.accounts drop constraint accounts_kind_check;
alter table public.accounts
  add constraint accounts_kind_check check (kind in ('current', 'credit_card', 'savings', 'other')),
  add column endute_status text,
  add column masked_identifier text,
  add column consent_renewal_due timestamptz,
  add column oldest_booking_date date,
  add column available_history_days integer,
  add column is_sandbox boolean not null default false;

-- ---------------------------------------------------------------------------
-- Transactions: extra Endute fields used for transfer detection and debugging.
-- ---------------------------------------------------------------------------
alter table public.transactions
  add column upstream_transaction_id text,
  add column bank_transaction_code text,
  add column enrichment_confidence numeric(4, 3),
  add column is_sandbox boolean not null default false;

-- ---------------------------------------------------------------------------
-- Which signed-in user owns the bank data. The Endute key returns one person's accounts,
-- so cron and webhook syncs need to know whose rows to write.
-- ---------------------------------------------------------------------------
alter table public.profiles add column is_bank_owner boolean not null default false;
create unique index profiles_one_bank_owner on public.profiles (is_bank_owner) where is_bank_owner;

-- ---------------------------------------------------------------------------
-- Webhook deliveries: dedupe on Endute's event id (same across retries).
-- Service role only: RLS on, no policies.
-- ---------------------------------------------------------------------------
create table public.webhook_events (
  id text primary key,
  type text not null,
  data jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error text
);
alter table public.webhook_events enable row level security;
revoke all on public.webhook_events from anon, authenticated;
grant all on public.webhook_events to service_role;

-- ---------------------------------------------------------------------------
-- Writing synced transactions. Bank fields are refreshed on every sync; the user's
-- pocket choices are kept, except that a row which stops being spend loses its pocket.
-- Pending rows for the account are replaced wholesale (Endute pending ids are not stable).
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
declare n integer;
begin
  if p_replace_pending then
    delete from public.transactions
    where account_id = p_account_id and user_id = p_user_id and is_pending
      and endute_transaction_id not in (
        select r->>'endute_transaction_id' from jsonb_array_elements(p_rows) r
      );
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
  return n;
end;
$$;

-- Re-classify existing rows when a newly synced row completes a transfer pair.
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
      pocket_id = case when c.kind = 'spend' then t.pocket_id else null end,
      category_source = case when c.kind = 'spend' then t.category_source else 'none' end,
      ai_confidence = case when c.kind = 'spend' then t.ai_confidence else null end
    from c
    where t.id = c.id and t.user_id = p_user_id and t.kind <> c.kind
    returning 1
  )
  select count(*)::int from u;
$$;

revoke execute on function public.upsert_endute_transactions(uuid, uuid, jsonb, boolean),
  public.set_transaction_kinds(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.upsert_endute_transactions(uuid, uuid, jsonb, boolean),
  public.set_transaction_kinds(uuid, jsonb) to service_role;

-- New columns follow the existing column-level rules: the app may read them, not write them.
grant select on public.bank_connections, public.accounts, public.transactions to authenticated;

-- ---------------------------------------------------------------------------
-- 2-hourly sync via pg_cron + pg_net. The function URL and shared secret live in Vault
-- (set once per project, never in git). Without them the job does nothing.
-- ---------------------------------------------------------------------------
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create or replace function public.trigger_endute_sync()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  fn_url text;
  secret text;
begin
  select decrypted_secret into fn_url from vault.decrypted_secrets where name = 'sync_endute_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'sync_cron_secret';
  if fn_url is null or secret is null then
    return;
  end if;
  perform net.http_post(
    url := fn_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-secret', secret),
    body := jsonb_build_object('trigger', 'cron'),
    timeout_milliseconds := 5000
  );
end;
$$;

revoke execute on function public.trigger_endute_sync() from public, anon, authenticated;

select cron.schedule('endute-sync-every-2h', '7 */2 * * *', $$ select public.trigger_endute_sync(); $$);

-- ---------------------------------------------------------------------------
-- Sync health for `npm run verify:sync`. Aggregates only: counts, day spans and flags.
-- No names, descriptions, amounts, balances or identifiers leave the database.
-- ---------------------------------------------------------------------------
create or replace function public.sync_health()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with acc as (
    select
      a.id,
      row_number() over (order by a.sort_order, a.created_at) as n,
      a.kind,
      a.is_hidden,
      a.is_sandbox,
      a.amount_sign,
      a.available_history_days,
      a.balance is not null as has_balance,
      extract(epoch from (now() - a.balance_fetched_at)) / 3600 as balance_age_hours
    from public.accounts a
    where a.user_id = (select id from public.profiles where is_bank_owner)
  ), tx as (
    select
      t.account_id,
      count(*) filter (where not t.is_pending) as booked,
      count(*) filter (where t.is_pending) as pending,
      count(*) filter (where t.is_pending and t.booking_date < current_date - 10) as stale_pending,
      count(*) filter (where t.amount > 0 and not t.is_pending) as positive,
      count(*) filter (where t.amount < 0 and not t.is_pending) as negative,
      count(*) filter (where t.kind = 'spend' and t.amount >= 0) as non_negative_spend,
      coalesce(max(t.booking_date) - min(t.booking_date), 0) as history_days
    from public.transactions t
    join acc on acc.id = t.account_id
    group by t.account_id
  ), dup as (
    -- Same account, date, amount and description, both booked: possible pending→booked double.
    select t.account_id, count(*) - count(distinct (t.booking_date, t.amount, t.description)) as possible_dupes
    from public.transactions t
    join acc on acc.id = t.account_id
    where not t.is_pending
    group by t.account_id
  )
  select jsonb_build_object(
    'owner_set', exists (select 1 from public.profiles where is_bank_owner),
    'accounts', coalesce(jsonb_agg(jsonb_build_object(
      'n', acc.n,
      'kind', acc.kind,
      'hidden', acc.is_hidden,
      'sandbox', acc.is_sandbox,
      'amount_sign', acc.amount_sign,
      'has_balance', acc.has_balance,
      'balance_age_hours', round(acc.balance_age_hours::numeric, 1),
      'booked', coalesce(tx.booked, 0),
      'pending', coalesce(tx.pending, 0),
      'stale_pending', coalesce(tx.stale_pending, 0),
      'positive', coalesce(tx.positive, 0),
      'negative', coalesce(tx.negative, 0),
      'non_negative_spend', coalesce(tx.non_negative_spend, 0),
      'history_days', coalesce(tx.history_days, 0),
      'available_history_days', acc.available_history_days,
      'possible_dupes', coalesce(dup.possible_dupes, 0)
    ) order by acc.n), '[]'::jsonb),
    'runs_24h', (
      select jsonb_object_agg(status, c) from (
        select status, count(*) as c from public.sync_runs
        where started_at > now() - interval '24 hours' group by status
      ) r
    ),
    'last_success_hours_ago', (
      select round((extract(epoch from (now() - max(finished_at))) / 3600)::numeric, 1)
      from public.sync_runs where status = 'succeeded'
    ),
    'cron_job', exists (select 1 from cron.job where jobname = 'endute-sync-every-2h'),
    'cron_configured', (
      select count(*) = 2 from vault.decrypted_secrets where name in ('sync_endute_url', 'sync_cron_secret')
    )
  )
  from acc
  left join tx on tx.account_id = acc.id
  left join dup on dup.account_id = acc.id;
$$;

revoke execute on function public.sync_health() from public, anon, authenticated;
grant execute on function public.sync_health() to service_role;
