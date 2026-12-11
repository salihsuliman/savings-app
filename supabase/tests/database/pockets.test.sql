begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(30);

-- Synthetic data only.
insert into auth.users (id, email, aud, role)
values ('00000000-0000-0000-0000-00000000000a', 'a@example.test', 'authenticated', 'authenticated'),
       ('00000000-0000-0000-0000-00000000000b', 'b@example.test', 'authenticated', 'authenticated');
insert into public.accounts (id, user_id, endute_account_id, institution, name, kind)
values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'acc_a', 'Bank', 'A current', 'current'),
       ('10000000-0000-0000-0000-0000000000ac', '00000000-0000-0000-0000-00000000000a', 'acc_ac', 'Bank', 'A card', 'credit_card'),
       ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'acc_b', 'Bank', 'B current', 'current');
insert into public.pockets (id, user_id, name, monthly_budget, sort_order)
values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'Food', 100, 1),
       ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', 'Snacks', null, 2),
       ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a', 'Old', null, 3),
       ('20000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'Food', 100, 1);
update public.pockets set archived_at = now() where id = '20000000-0000-0000-0000-000000000003';

-- merchant_key: the same cases as merchantKey() in normalise.test.ts.
select is(public.merchant_key('Tesco Stores Ltd', null, null), 'tesco stores', 'key drops company suffixes');
select is(public.merchant_key('PAYPAL *SPOTIFY', null, null), 'paypal', 'key drops the star suffix');
select is(public.merchant_key(null, 'M&S Simply-Food', 'x'), 'm&s simply food', 'key falls back to counterparty');
select is(public.merchant_key(null, null, 'TFL.GOV.UK/CP'), 'tfl gov cp', 'key falls back to description');
select is(public.merchant_key(null, null, null), null, 'no text, no key');
select is(public.merchant_key('London Ltd', null, null), null, 'nothing left after cleaning, no key');

-- Sorting new spending
insert into public.merchant_rules (user_id, match_key, pocket_id, source) values
  ('00000000-0000-0000-0000-00000000000a', 'tesco', '20000000-0000-0000-0000-000000000001', 'manual'),
  ('00000000-0000-0000-0000-00000000000a', 'oldshop', '20000000-0000-0000-0000-000000000003', 'manual');
insert into public.transactions (id, user_id, endute_transaction_id, account_id, booking_date, amount, raw_amount, kind, merchant_name)
values ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 't1', '10000000-0000-0000-0000-00000000000a', '2026-12-05', -10, -10, 'spend', 'TESCO'),
       ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', 't2', '10000000-0000-0000-0000-00000000000a', '2026-12-06', -20, -20, 'spend', 'Pret'),
       ('30000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a', 't3', '10000000-0000-0000-0000-00000000000a', '2026-11-07', -30, -30, 'spend', 'PRET'),
       ('30000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000000a', 't4', '10000000-0000-0000-0000-00000000000a', '2026-12-08', -40, -40, 'spend', 'Pret Ltd'),
       ('30000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-00000000000a', 't5', '10000000-0000-0000-0000-00000000000a', '2026-12-08', -50, -50, 'spend', 'Oldshop'),
       ('30000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-00000000000a', 't6', '10000000-0000-0000-0000-00000000000a', '2026-12-08', 900, 900, 'income', 'Tesco'),
       ('30000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 't7', '10000000-0000-0000-0000-00000000000b', '2026-12-05', -5, -5, 'spend', 'Tesco');

select is((select pocket_id::text || category_source from public.transactions where endute_transaction_id = 't1'),
  '20000000-0000-0000-0000-000000000001rule', 'a rule sorts new spending');
select ok((select p.is_system and t.category_source = 'none' from public.transactions t join public.pockets p on p.id = t.pocket_id where t.endute_transaction_id = 't2'),
  'spending with no rule goes to Other');
select ok((select p.is_system from public.transactions t join public.pockets p on p.id = t.pocket_id where t.endute_transaction_id = 't5'),
  'a rule for an archived pocket is ignored');
select is((select pocket_id from public.transactions where endute_transaction_id = 't6'), null, 'income gets no pocket');
select ok((select p.is_system and p.user_id = t.user_id from public.transactions t join public.pockets p on p.id = t.pocket_id where t.endute_transaction_id = 't7'),
  'another user''s rules do not apply');

-- Moving, as user A
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

select is(public.merchant_match_count('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002'), 2,
  'counts other transactions from the same merchant');
select is(public.move_transaction('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002'), 0, 'just this one moves nothing else');
select is((select category_source from public.transactions where endute_transaction_id = 't2'), 'manual', 'a moved transaction is manual');
select is((select count(*)::int from public.merchant_rules where match_key = 'pret'), 0, 'just this one writes no rule');

select is(public.move_transaction('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', true, false), 0, 'every time, without past ones');
select is((select pocket_id from public.merchant_rules where match_key = 'pret'), '20000000-0000-0000-0000-000000000001'::uuid, 'every time writes a rule');
select ok((select p.is_system from public.transactions t join public.pockets p on p.id = t.pocket_id where t.endute_transaction_id = 't4'),
  'past ones stay put unless asked');
select is(public.move_transaction('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', true, true), 1, 'past ones move when asked');
select is((select pocket_id from public.transactions where endute_transaction_id = 't2'), '20000000-0000-0000-0000-000000000002'::uuid,
  'a hand-placed transaction is never moved by a rule');
select is((select spent from public.pocket_period_summary('2026-12-01', '2026-12-31') where name = 'Food'), 50.00,
  'the pocket total follows the move (10 Tesco + 40 Pret)');

select throws_ok($$ select public.move_transaction('30000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000001') $$, 'not_spending', 'income cannot be moved');
select throws_ok($$ select public.move_transaction('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003') $$, 'pocket_not_available', 'not into an archived pocket');
select throws_ok($$ select public.move_transaction('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000b') $$, 'pocket_not_available', 'not into another user''s pocket');
select throws_ok($$ select public.move_transaction('30000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-000000000001') $$, 'transaction_not_found', 'not another user''s transaction');

-- Creating and reordering
insert into public.pockets (name) values ('New');
select is((select user_id from public.pockets where name = 'New'), '00000000-0000-0000-0000-00000000000a'::uuid, 'a new pocket belongs to the caller');
select public.reorder_pockets(array['20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001']::uuid[]);
select is((select array_agg(name order by sort_order) from public.pockets where name in ('Food', 'Snacks')), array['Snacks', 'Food'], 'pockets reorder');

-- Back to the service: a pending payment moved by hand keeps its pocket when it clears.
reset role;
insert into public.transactions (user_id, endute_transaction_id, account_id, booking_date, amount, raw_amount, kind, merchant_name, is_pending, pocket_id, category_source)
values ('00000000-0000-0000-0000-00000000000a', 'p1', '10000000-0000-0000-0000-00000000000a', '2026-12-09', -7.25, -7.25, 'spend', 'Costa', true, '20000000-0000-0000-0000-000000000002', 'manual');
select public.upsert_endute_transactions('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a',
  '[{"endute_transaction_id":"b1","booking_date":"2026-12-10","amount":"-7.25","raw_amount":"-7.25","currency":"GBP","merchant_name":"COSTA","is_pending":false,"kind":"spend"},
    {"endute_transaction_id":"b2","booking_date":"2026-12-10","amount":"-9.00","raw_amount":"-9.00","currency":"GBP","merchant_name":"COSTA","is_pending":false,"kind":"spend"}]');
select is((select pocket_id::text || category_source from public.transactions where endute_transaction_id = 'b1'),
  '20000000-0000-0000-0000-000000000002manual', 'the booked payment keeps the pending one''s pocket');
select is((select category_source from public.transactions where endute_transaction_id = 'b2'), 'none', 'a different amount is not matched');

-- Flipping an account's sign re-signs its history.
insert into public.transactions (user_id, endute_transaction_id, account_id, booking_date, amount, raw_amount, kind)
values ('00000000-0000-0000-0000-00000000000a', 'c1', '10000000-0000-0000-0000-0000000000ac', '2026-01-05', 12, 12, 'income'),
       ('00000000-0000-0000-0000-00000000000a', 'c2', '10000000-0000-0000-0000-0000000000ac', '2026-01-06', -3, -3, 'spend'),
       ('00000000-0000-0000-0000-00000000000a', 'c3', '10000000-0000-0000-0000-0000000000ac', '2026-01-07', -80, -80, 'transfer');
update public.accounts set amount_sign = -1 where id = '10000000-0000-0000-0000-0000000000ac';
select results_eq(
  $$ select endute_transaction_id, amount, kind, pocket_id is not null from public.transactions where account_id = '10000000-0000-0000-0000-0000000000ac' order by 1 $$,
  $$ values ('c1', -12.00, 'spend', true), ('c2', 3.00, 'refund', false), ('c3', 80.00, 'transfer', false) $$,
  'changing amount_sign re-signs the whole account');

select * from finish();
rollback;
