begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(21);

-- Synthetic data only.
insert into auth.users (id, email, aud, role)
values ('00000000-0000-0000-0000-00000000000a', 'a@example.test', 'authenticated', 'authenticated'),
       ('00000000-0000-0000-0000-00000000000b', 'b@example.test', 'authenticated', 'authenticated');
insert into public.accounts (id, user_id, endute_account_id, institution, name, kind)
values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'acc_a', 'Bank', 'Current', 'current');
insert into public.pockets (id, user_id, name, kind, target_amount)
values ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a', 'Trip', 'savings', 500);
insert into public.transactions (id, user_id, endute_transaction_id, account_id, booking_date, amount, raw_amount, kind, counterparty, pocket_id, category_source)
values ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 't1', '10000000-0000-0000-0000-00000000000a', current_date, -900, -900, 'transfer', 'Card payment', null, 'none'),
       ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', 't2', '10000000-0000-0000-0000-00000000000a', current_date - 30, -800, -800, 'transfer', 'CARD PAYMENT', null, 'none'),
       ('30000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a', 't3', '10000000-0000-0000-0000-00000000000a', current_date, -20, -20, 'spend', 'Card payment', null, 'none'),
       ('30000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000000a', 't4', '10000000-0000-0000-0000-00000000000a', current_date, -50, -50, 'spend', 'Tesco', null, 'none'),
       ('30000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-00000000000a', 't5', '10000000-0000-0000-0000-00000000000a', current_date, -70, -70, 'transfer', 'Saver', '20000000-0000-0000-0000-000000000003', 'manual');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

-- Just this one
select is(public.hide_match_count('30000000-0000-0000-0000-000000000001'), 1, 'counts others like it, of the same kind');
select is(public.hide_transaction('30000000-0000-0000-0000-000000000001'), 0, 'just this one hides nothing else');
select is((select hidden from public.transactions where endute_transaction_id = 't1'), true, 'it is hidden');
select is((select count(*)::int from public.hide_rules), 0, 'and makes no rule');

-- Every time, past ones too
select is(public.hide_transaction('30000000-0000-0000-0000-000000000001', true, true), 1, 'every time can hide past ones');
select is((select hidden from public.transactions where endute_transaction_id = 't3'), false, 'but not spending with the same name');

-- Totals
select is(public.spending_total(current_date, current_date), 70.00, 'spending starts whole');
select public.hide_transaction('30000000-0000-0000-0000-000000000004');
select is(public.spending_total(current_date, current_date), 20.00, 'hidden spending leaves the total');
select is((select spent from public.pocket_period_summary(current_date, current_date) where is_system), 20.00, 'and its pocket');
select is((select spent_this_period from public.account_overview), 20.00, 'and its card');
select is((select saved from public.savings_summary()), 70.00, 'a savings bucket starts whole');
select public.hide_transaction('30000000-0000-0000-0000-000000000005');
select is((select saved from public.savings_summary()), 0.00, 'hidden money leaves its bucket');

-- New ones
reset role;
insert into public.transactions (user_id, endute_transaction_id, account_id, booking_date, amount, raw_amount, kind, counterparty)
values ('00000000-0000-0000-0000-00000000000a', 'n1', '10000000-0000-0000-0000-00000000000a', current_date, -950, -950, 'transfer', 'Card Payment'),
       ('00000000-0000-0000-0000-00000000000a', 'n2', '10000000-0000-0000-0000-00000000000a', current_date, -5, -5, 'spend', 'Card Payment');
select is((select hidden from public.transactions where endute_transaction_id = 'n1'), true, 'the next one hides itself');
select is((select hidden from public.transactions where endute_transaction_id = 'n2'), false, 'spending with the same name does not');
update public.transactions set kind = 'transfer', pocket_id = null where endute_transaction_id = 'n2';
select is((select hidden from public.transactions where endute_transaction_id = 'n2'), true, 'until it turns out to be a transfer');

-- Bringing back
set local role authenticated;
select public.unhide_transaction((select id from public.transactions where endute_transaction_id = 'n1'));
reset role;
update public.transactions set kind = 'transfer', amount = -951 where endute_transaction_id = 'n1';
select is((select hidden from public.transactions where endute_transaction_id = 'n1'), false, 'one brought back stays back after a sync');
set local role authenticated;
select is(public.unhide_transaction('30000000-0000-0000-0000-000000000001', true), 2, 'bringing all back returns the rest');
select is((select count(*)::int from public.hide_rules), 0, 'and stops hiding new ones');

-- A pending payment stays hidden when it clears
reset role;
insert into public.transactions (user_id, endute_transaction_id, account_id, booking_date, amount, raw_amount, kind, merchant_name, is_pending, hidden)
values ('00000000-0000-0000-0000-00000000000a', 'p1', '10000000-0000-0000-0000-00000000000a', current_date, -7.25, -7.25, 'spend', 'Costa', true, true);
select public.upsert_endute_transactions('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a',
  jsonb_build_array(jsonb_build_object('endute_transaction_id', 'b1', 'booking_date', current_date, 'amount', '-7.25', 'raw_amount', '-7.25', 'currency', 'GBP', 'merchant_name', 'COSTA', 'is_pending', false, 'kind', 'spend')));
select is((select hidden from public.transactions where endute_transaction_id = 'b1'), true, 'a hidden pending payment stays hidden when it clears');

-- Other people
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';
select throws_ok($$ select public.hide_transaction('30000000-0000-0000-0000-000000000003') $$, 'transaction_not_found', 'nobody else can hide these');
select throws_ok($$ insert into public.hide_rules (user_id, match_key, kind) values ('00000000-0000-0000-0000-00000000000a', 'x', 'spend') $$, '42501', null, 'or make rules for someone else');

select * from finish();
rollback;
