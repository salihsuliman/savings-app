begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(24);

-- Synthetic data only.
insert into auth.users (id, email, aud, role)
values ('00000000-0000-0000-0000-00000000000a', 'a@example.test', 'authenticated', 'authenticated'),
       ('00000000-0000-0000-0000-00000000000b', 'b@example.test', 'authenticated', 'authenticated');
insert into public.accounts (id, user_id, endute_account_id, institution, name, kind, balance)
values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'acc_a', 'Bank', 'Current', 'current', 100),
       ('10000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000a', 'acc_c', 'Bank', 'Saver', 'savings', 900);
insert into public.pockets (id, user_id, name, kind, target_amount, linked_account_id, in_total)
values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'Food', 'spending', null, null, true),
       ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', 'Investing', 'spending', null, null, false),
       ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a', 'Holiday', 'savings', 1000, null, true),
       ('20000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000000a', 'Linked', 'savings', 1000, '10000000-0000-0000-0000-00000000000c', true);
insert into public.transactions (id, user_id, endute_transaction_id, account_id, booking_date, amount, raw_amount, kind, counterparty)
values ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 't1', '10000000-0000-0000-0000-00000000000a', '2026-12-05', -200, -200, 'transfer', 'Savings pot'),
       ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', 't2', '10000000-0000-0000-0000-00000000000a', '2026-11-05', -150, -150, 'transfer', 'Savings pot'),
       ('30000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a', 't3', '10000000-0000-0000-0000-00000000000a', '2026-12-06', 80, 80, 'transfer', 'Savings pot'),
       ('30000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000000a', 't4', '10000000-0000-0000-0000-00000000000a', '2026-12-07', -50, -50, 'spend', 'Tesco'),
       ('30000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-00000000000a', 't5', '10000000-0000-0000-0000-00000000000a', '2026-12-08', -30, -30, 'spend', 'Vanguard'),
       ('30000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-00000000000a', 't6', '10000000-0000-0000-0000-00000000000a', '2026-12-09', 10, 10, 'income', 'Sam');

select is((select count(*)::int from public.transactions where kind <> 'spend' and pocket_id is not null), 0, 'transfers and income start out of pockets');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

select is(public.spending_total('2026-12-01', '2026-12-31'), 80.00, 'the total starts as all spending');

-- 1. Transfers into pockets
select lives_ok($$ select public.move_transaction('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001') $$, 'a transfer can go in a pocket');
select is((select spent from public.pocket_period_summary('2026-12-01', '2026-12-31') where name = 'Food'), 200.00, 'it counts in that pocket');
select is(public.spending_total('2026-12-01', '2026-12-31'), 280.00, 'and in the total, if the pocket does');
select lives_ok($$ select public.move_transaction('30000000-0000-0000-0000-000000000001', null) $$, 'and it can be taken back out');
select is((select pocket_id from public.transactions where endute_transaction_id = 't1'), null, 'leaving it in no pocket');

-- "Every time", into a savings bucket
select is(public.merchant_match_count('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003'), 2, 'counts other transfers of the same kind');
select is(public.move_transaction('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003', true, true), 2, 'a savings bucket can take transfers, past ones too');
select is((select saved from public.savings_summary() where pocket_id = '20000000-0000-0000-0000-000000000003'), 270.00, 'money out adds to the bucket, money back takes off (200 + 150 - 80)');
select is(public.spending_total('2026-12-01', '2026-12-31'), 80.00, 'savings never count as spending');
select throws_ok($$ select public.move_transaction('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000004') $$, 'pocket_not_available', 'not into a bucket that follows an account');
select is((select kind from public.merchant_rules where match_key = 'savings pot'), 'transfer', 'the rule remembers it was a transfer');

reset role;
insert into public.transactions (user_id, endute_transaction_id, account_id, booking_date, amount, raw_amount, kind, counterparty)
values ('00000000-0000-0000-0000-00000000000a', 'n1', '10000000-0000-0000-0000-00000000000a', '2026-12-10', -25, -25, 'transfer', 'Savings pot'),
       ('00000000-0000-0000-0000-00000000000a', 'n2', '10000000-0000-0000-0000-00000000000a', '2026-12-10', -5, -5, 'spend', 'Savings pot');
select is((select pocket_id from public.transactions where endute_transaction_id = 'n1'), '20000000-0000-0000-0000-000000000003'::uuid, 'the next transfer follows the rule');
select ok((select p.is_system from public.transactions t join public.pockets p on p.id = t.pocket_id where t.endute_transaction_id = 'n2'), 'spending with the same name does not');
delete from public.transactions where endute_transaction_id in ('n1', 'n2');

-- A sync leaves the user's choices alone
update public.transactions set pocket_id = null, category_source = 'manual' where endute_transaction_id = 't3';
select public.upsert_endute_transactions('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a',
  '[{"endute_transaction_id":"t1","booking_date":"2026-12-05","amount":"-200","raw_amount":"-200","currency":"GBP","counterparty":"Savings pot","is_pending":false,"kind":"transfer"},
    {"endute_transaction_id":"t2","booking_date":"2026-11-05","amount":"-150","raw_amount":"-150","currency":"GBP","counterparty":"Savings pot","is_pending":false,"kind":"transfer"},
    {"endute_transaction_id":"t3","booking_date":"2026-12-06","amount":"80","raw_amount":"80","currency":"GBP","counterparty":"Savings pot","is_pending":false,"kind":"transfer"}]');
select is((select count(*)::int from public.transactions where endute_transaction_id in ('t1', 't2') and pocket_id = '20000000-0000-0000-0000-000000000003'), 2, 'a sync keeps transfers where they were put');
select is((select pocket_id from public.transactions where endute_transaction_id = 't3'), null, 'and out of where they were taken from');

-- 2. What counts as spent
set local role authenticated;
select public.move_transaction('30000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001');
select public.move_transaction('30000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000002');
select is(public.spending_total('2026-12-01', '2026-12-31'), 50.00, 'a pocket that does not count is left out');
update public.pockets set in_total = true where name = 'Investing';
select is(public.spending_total('2026-12-01', '2026-12-31'), 80.00, 'and comes back when switched on');
select public.move_transaction('30000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000001');
select is(public.spending_total('2026-12-01', '2026-12-31'), 70.00, 'money back in a pocket comes off the total');

-- 3. Cards
update public.accounts set is_hidden = true, hide_amount = true where name = 'Saver';
select is((select is_hidden and hide_amount from public.account_overview where name = 'Saver'), true, 'a hidden account is still listed, with its settings');
select is((select count(*)::int from public.account_overview), 2, 'only the caller''s accounts');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';
select is(public.spending_total('2026-12-01', '2026-12-31'), 0.00, 'another user''s total is their own');
select throws_ok($$ select public.move_transaction('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001') $$, 'transaction_not_found', 'and they cannot move these');

select * from finish();
rollback;
