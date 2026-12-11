begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(13);

-- Synthetic data only.
insert into auth.users (id, email, aud, role)
values ('00000000-0000-0000-0000-00000000000a', 'a@example.test', 'authenticated', 'authenticated'),
       ('00000000-0000-0000-0000-00000000000b', 'b@example.test', 'authenticated', 'authenticated');
insert into public.accounts (id, user_id, endute_account_id, institution, name, kind, balance)
values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'acc_a', 'Bank', 'Saver', 'savings', 900),
       ('10000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000a', 'acc_c', 'Bank', 'Overdrawn', 'current', -50);
insert into public.pockets (id, user_id, name, kind, target_amount, linked_account_id)
values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'Linked', 'savings', 2000, '10000000-0000-0000-0000-00000000000a'),
       ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', 'Manual', 'savings', 1000, null),
       ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a', 'New', 'savings', 1000, null),
       ('20000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000000a', 'Food', 'spending', null, null),
       ('20000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-00000000000a', 'Overdrawn', 'savings', 100, '10000000-0000-0000-0000-00000000000c'),
       ('20000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'Theirs', 'savings', 500, null);
insert into public.transactions (user_id, endute_transaction_id, account_id, booking_date, amount, raw_amount, kind)
values ('00000000-0000-0000-0000-00000000000a', 's0', '10000000-0000-0000-0000-00000000000a', current_date - 200, 500, 500, 'transfer'),
       ('00000000-0000-0000-0000-00000000000a', 's1', '10000000-0000-0000-0000-00000000000a', current_date - 60, 300, 300, 'transfer'),
       ('00000000-0000-0000-0000-00000000000a', 's2', '10000000-0000-0000-0000-00000000000a', current_date - 30, -30, -30, 'transfer');
insert into public.savings_entries (user_id, pocket_id, amount, entry_date)
values ('00000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-00000000000b', 77, current_date);

select throws_ok($$ insert into public.pockets (user_id, name, kind, target_amount, linked_account_id)
  values ('00000000-0000-0000-0000-00000000000a', 'Twice', 'savings', 10, '10000000-0000-0000-0000-00000000000a') $$,
  '23505', null, 'one bucket per linked account');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

insert into public.savings_entries (pocket_id, amount, entry_date) values
  ('20000000-0000-0000-0000-000000000002', 400, current_date - 45),
  ('20000000-0000-0000-0000-000000000002', 100, current_date - 20),
  ('20000000-0000-0000-0000-000000000002', -10, current_date - 5),
  ('20000000-0000-0000-0000-000000000003', 250, current_date - 3);

select is((select saved from public.savings_summary() where pocket_id = '20000000-0000-0000-0000-000000000001'), 900.00, 'linked: saved is the balance');
select is((select per_month from public.savings_summary() where pocket_id = '20000000-0000-0000-0000-000000000001'), round(270 / 90.0 * 365.25 / 12, 2), 'linked: pace is the last 90 days');
select is((select saved from public.savings_summary() where pocket_id = '20000000-0000-0000-0000-000000000002'), 490.00, 'manual: saved adds up the entries');
select is((select per_month from public.savings_summary() where pocket_id = '20000000-0000-0000-0000-000000000002'), round(90 / 45.0 * 365.25 / 12, 2), 'manual: the opening amount is not part of the pace');
select is((select per_month from public.savings_summary() where pocket_id = '20000000-0000-0000-0000-000000000003'), null, 'no pace before 14 days');
select is((select saved from public.savings_summary() where pocket_id = '20000000-0000-0000-0000-000000000005'), 0.00, 'an overdrawn account counts as nothing saved');
select is((select count(*)::int from public.savings_summary()), 4, 'only the caller''s savings buckets');
select is((select count(*)::int from public.savings_entries), 4, 'another user''s entries are hidden');

select throws_ok($$ insert into public.savings_entries (pocket_id, amount) values ('20000000-0000-0000-0000-000000000004', 5) $$, '42501', null, 'not into a spending pocket');
select throws_ok($$ insert into public.savings_entries (pocket_id, amount) values ('20000000-0000-0000-0000-00000000000b', 5) $$, '42501', null, 'not into another user''s bucket');
select throws_ok($$ insert into public.savings_entries (pocket_id, amount) values ('20000000-0000-0000-0000-000000000002', 0) $$, '23514', null, 'not zero');

delete from public.savings_entries where amount = -10;
select is((select saved from public.savings_summary() where pocket_id = '20000000-0000-0000-0000-000000000002'), 500.00, 'deleting an entry updates the total');

select * from finish();
rollback;
