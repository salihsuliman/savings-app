begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(17);

-- Synthetic data only.
insert into auth.users (id, email, aud, role)
values ('00000000-0000-0000-0000-00000000000a', 'a@example.test', 'authenticated', 'authenticated'),
       ('00000000-0000-0000-0000-00000000000b', 'b@example.test', 'authenticated', 'authenticated');
insert into public.accounts (id, user_id, endute_account_id, institution, name, kind)
values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'acc_a', 'Bank', 'Current', 'current');
insert into public.pockets (id, user_id, name)
values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'Car');
insert into public.transactions (id, user_id, endute_transaction_id, account_id, booking_date, amount, raw_amount, kind, merchant_name, pocket_id)
values ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 't1', '10000000-0000-0000-0000-00000000000a', '2026-12-05', -60, -60, 'spend', 'Shell', '20000000-0000-0000-0000-000000000001'),
       ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', 't2', '10000000-0000-0000-0000-00000000000a', '2026-12-06', -55, -55, 'spend', 'SHELL', '20000000-0000-0000-0000-000000000001'),
       ('30000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a', 't3', '10000000-0000-0000-0000-00000000000a', '2026-12-07', -40, -40, 'spend', 'BP', '20000000-0000-0000-0000-000000000001'),
       ('30000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000000a', 't4', '10000000-0000-0000-0000-00000000000a', '2026-12-08', -12, -12, 'spend', 'Car Wash', '20000000-0000-0000-0000-000000000001'),
       ('30000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-00000000000a', 't5', '10000000-0000-0000-0000-00000000000a', '2026-12-09', -99, -99, 'spend', 'Esso', '20000000-0000-0000-0000-000000000001');
update public.transactions set hidden = true where endute_transaction_id = 't5';

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

select results_eq($$ select name, spent, transactions from public.pocket_breakdown('20000000-0000-0000-0000-000000000001', '2026-12-01', '2026-12-31') $$,
  $$ values ('Shell', 115.00, 2::bigint), ('BP', 40.00, 1::bigint), ('Car Wash', 12.00, 1::bigint) $$,
  'groups the same name whatever the case, biggest first, hidden left out');

-- Rename just this one
select is(public.rename_match_count('30000000-0000-0000-0000-000000000003'), 0, 'nothing else from BP');
select is(public.rename_transaction('30000000-0000-0000-0000-000000000003', '  Petrol '), 0, 'renames just the one');
select is((select display_name from public.transactions where endute_transaction_id = 't3'), 'Petrol', 'trimmed');

-- Every time, with past ones
select is(public.rename_match_count('30000000-0000-0000-0000-000000000001'), 1, 'counts the other Shell');
select is(public.rename_transaction('30000000-0000-0000-0000-000000000001', 'Petrol', true, true), 1, 'renames the other Shell too');
select results_eq($$ select name, spent, transactions from public.pocket_breakdown('20000000-0000-0000-0000-000000000001', '2026-12-01', '2026-12-31') $$,
  $$ values ('Petrol', 155.00, 3::bigint), ('Car Wash', 12.00, 1::bigint) $$,
  'renamed ones group together');
select is((select name from public.rename_rules), 'Petrol', 'and the rule is kept');
select throws_ok($$ insert into public.rename_rules (match_key, kind, name) values ('x', 'spend', 'y') $$, '42501', null, 'rules change only through renaming');

reset role;
insert into public.transactions (user_id, endute_transaction_id, account_id, booking_date, amount, raw_amount, kind, merchant_name)
values ('00000000-0000-0000-0000-00000000000a', 'n1', '10000000-0000-0000-0000-00000000000a', '2026-12-10', -50, -50, 'spend', 'Shell'),
       ('00000000-0000-0000-0000-00000000000a', 'n2', '10000000-0000-0000-0000-00000000000a', '2026-12-10', 5, 5, 'refund', 'Shell');
select is((select display_name from public.transactions where endute_transaction_id = 'n1'), 'Petrol', 'the next one is named as it arrives');
select is((select display_name from public.transactions where endute_transaction_id = 'n2'), null, 'but not a refund from the same place');
update public.transactions set amount = -51 where endute_transaction_id = 'n1';
select is((select display_name from public.transactions where endute_transaction_id = 'n1'), 'Petrol', 'a sync leaves the name alone');

-- Back to the bank's name
set local role authenticated;
select is(public.rename_transaction('30000000-0000-0000-0000-000000000001', null, true, true), 2, 'going back to the bank name can take the others with it');
select is((select count(*)::int from public.transactions where display_name is not null), 1, 'only the one renamed by itself keeps its name');
select is((select count(*)::int from public.rename_rules), 0, 'and new ones are no longer renamed');
select throws_ok($$ select public.rename_transaction('30000000-0000-0000-0000-000000000004', repeat('x', 61)) $$, 'name_too_long', 'names stay short');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';
select throws_ok($$ select public.rename_transaction('30000000-0000-0000-0000-000000000004', 'Mine') $$, 'transaction_not_found', 'nobody else can rename these');

select * from finish();
rollback;
