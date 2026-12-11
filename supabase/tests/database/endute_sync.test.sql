begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(14);

-- Synthetic user, account and pocket.
insert into auth.users (id, email, aud, role)
values ('00000000-0000-0000-0000-0000000000e1', 'sync@example.test', 'authenticated', 'authenticated');
insert into public.accounts (id, user_id, endute_account_id, institution, name, kind)
values ('10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'acc_e1', 'Sandbox Bank', 'Current', 'current');
insert into public.pockets (id, user_id, name, monthly_budget)
values ('20000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'Food', 100);

-- Endute status values are accepted; made-up ones are not.
select lives_ok($$
  insert into public.bank_connections (user_id, endute_connection_id, institution, status)
  values ('00000000-0000-0000-0000-0000000000e1', 'conn_e1', 'Sandbox Bank', 'awaiting_auth')
$$, 'Endute connection status awaiting_auth is accepted');
select throws_ok($$
  update public.bank_connections set status = 'needs_reconnecting' where endute_connection_id = 'conn_e1'
$$, '23514', null, 'old made-up status is rejected');

-- First sync: two booked rows and one pending row.
select is(public.upsert_endute_transactions(
  '00000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-0000000000e1',
  '[{"endute_transaction_id":"e-1","booking_date":"2026-12-01","amount":"-12.50","raw_amount":"-12.50","currency":"GBP","description":"TESCO","is_pending":false,"kind":"spend","raw":{}},
    {"endute_transaction_id":"e-2","booking_date":"2026-12-02","amount":"-4.00","raw_amount":"-4.00","currency":"GBP","description":"PRET","is_pending":false,"kind":"spend","raw":{}},
    {"endute_transaction_id":"p-1","booking_date":"2026-12-03","amount":"-7.45","raw_amount":"-7.45","currency":"GBP","description":"COSTA","is_pending":true,"kind":"spend","raw":{}}]'::jsonb
), 3, 'first sync writes 3 rows');

-- The user files e-1 and e-2 into Food.
update public.transactions set pocket_id = '20000000-0000-0000-0000-0000000000e1', category_source = 'manual'
where endute_transaction_id in ('e-1', 'e-2');

-- Second sync: same booked rows (e-2 now a transfer), pending p-1 replaced by p-2.
select is(public.upsert_endute_transactions(
  '00000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-0000000000e1',
  '[{"endute_transaction_id":"e-1","booking_date":"2026-12-01","amount":"-12.50","raw_amount":"-12.50","currency":"GBP","description":"TESCO STORES","is_pending":false,"kind":"spend","raw":{}},
    {"endute_transaction_id":"e-2","booking_date":"2026-12-02","amount":"-4.00","raw_amount":"-4.00","currency":"GBP","description":"PRET","is_pending":false,"kind":"transfer","raw":{}},
    {"endute_transaction_id":"p-2","booking_date":"2026-12-04","amount":"-3.10","raw_amount":"-3.10","currency":"GBP","description":"LONDIS","is_pending":true,"kind":"spend","raw":{}}]'::jsonb
), 3, 'second sync writes 3 rows');

select is((select count(*)::int from public.transactions where user_id = '00000000-0000-0000-0000-0000000000e1'), 3,
  'no duplicates after two syncs (2 booked + 1 current pending)');
select is((select count(*)::int from public.transactions where endute_transaction_id = 'p-1'), 0,
  'stale pending row is removed');
select is((select description from public.transactions where endute_transaction_id = 'e-1'), 'TESCO STORES',
  'bank fields are refreshed');
select is((select pocket_id from public.transactions where endute_transaction_id = 'e-1'),
  '20000000-0000-0000-0000-0000000000e1'::uuid, 'the user''s pocket choice survives a resync');
select is((select pocket_id from public.transactions where endute_transaction_id = 'e-2'),
  '20000000-0000-0000-0000-0000000000e1'::uuid, 'a row the user placed keeps its pocket, even if it becomes a transfer');

-- Re-classification of an existing row.
select is(public.set_transaction_kinds('00000000-0000-0000-0000-0000000000e1',
  jsonb_build_array(jsonb_build_object('id', (select id from public.transactions where endute_transaction_id = 'e-1'), 'kind', 'transfer'))),
  1, 'set_transaction_kinds updates one row');

-- Only one bank owner (the seed marks the dev user).
update public.profiles set is_bank_owner = false;
update public.profiles set is_bank_owner = true where id = '00000000-0000-0000-0000-0000000000e1';
select throws_ok($$
  update public.profiles set is_bank_owner = true where id = 'd0000000-0000-0000-0000-000000000001'
$$, '23505', null, 'only one profile can own the bank data');

-- Signed-in users cannot call the sync functions or see webhook events.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}';
select throws_ok($$
  select public.upsert_endute_transactions('00000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-0000000000e1', '[]'::jsonb)
$$, '42501', null, 'authenticated cannot call upsert_endute_transactions');
select throws_ok($$ select public.trigger_endute_sync() $$, '42501', null,
  'authenticated cannot call trigger_endute_sync');
select throws_ok($$ select * from public.webhook_events $$, '42501', null,
  'authenticated cannot read webhook_events');
reset role;

select * from finish();
rollback;
