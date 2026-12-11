begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(24);

-- Two users. Synthetic data only.
insert into auth.users (id, email, aud, role)
values ('00000000-0000-0000-0000-00000000000a', 'a@example.test', 'authenticated', 'authenticated'),
       ('00000000-0000-0000-0000-00000000000b', 'b@example.test', 'authenticated', 'authenticated');

-- New-user trigger
select is((select count(*)::int from public.profiles where id in
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b')), 2,
  'each new user gets a profile');
select is((select count(*)::int from public.pockets
  where user_id = '00000000-0000-0000-0000-00000000000a' and is_system and name = 'Other'), 1,
  'each new user gets exactly one Other pocket');

-- Seed bank data as the service (table owner), as the sync function would.
insert into public.accounts (id, user_id, endute_account_id, institution, name, kind)
values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'acc_a', 'Sandbox Bank', 'A current', 'current'),
       ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'acc_b', 'Sandbox Bank', 'B current', 'current');
insert into public.pockets (id, user_id, name, monthly_budget)
values ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Food', 100),
       ('20000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'Food', 100);
insert into public.transactions (id, user_id, endute_transaction_id, account_id, booking_date, amount, raw_amount, kind, pocket_id)
values ('30000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'tx_a1', '10000000-0000-0000-0000-00000000000a', '2026-12-05', -60.00, -60.00, 'spend', '20000000-0000-0000-0000-00000000000a'),
       ('30000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', 'tx_a2', '10000000-0000-0000-0000-00000000000a', '2026-12-06', -55.50, -55.50, 'spend', '20000000-0000-0000-0000-00000000000a'),
       ('30000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000000a', 'tx_a3', '10000000-0000-0000-0000-00000000000a', '2026-12-07', 1500.00, 1500.00, 'income', null),
       ('30000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-00000000000a', 'tx_a4', '10000000-0000-0000-0000-00000000000a', '2026-11-30', -9.99, -9.99, 'spend', '20000000-0000-0000-0000-00000000000a'),
       ('30000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'tx_b1', '10000000-0000-0000-0000-00000000000b', '2026-12-05', -10.00, -10.00, 'spend', '20000000-0000-0000-0000-00000000000b');

-- Cross-user links are rejected even for the service role.
select throws_ok($$
  insert into public.transactions (user_id, endute_transaction_id, account_id, booking_date, amount, raw_amount, kind)
  values ('00000000-0000-0000-0000-00000000000a', 'tx_bad', '10000000-0000-0000-0000-00000000000b', '2026-12-05', -1, -1, 'spend')
$$, '23503', null, 'a transaction cannot point at another user''s account');
select lives_ok($$
  insert into public.transactions (user_id, endute_transaction_id, account_id, booking_date, amount, raw_amount, kind, pocket_id)
  values ('00000000-0000-0000-0000-00000000000a', 'tx_inc', '10000000-0000-0000-0000-00000000000a', '2026-12-05', 5, 5, 'income', '20000000-0000-0000-0000-00000000000a')
$$, 'any kind of transaction can have a pocket');
delete from public.transactions where endute_transaction_id = 'tx_inc';

-- Period maths
select results_eq($$ select * from public.period_bounds(1, '2026-12-10') $$,
  $$ values ('2026-12-01'::date, '2026-12-31'::date) $$, 'calendar month period');
select results_eq($$ select * from public.period_bounds(25, '2026-12-10') $$,
  $$ values ('2026-11-25'::date, '2026-12-24'::date) $$, 'payday period before the start day');
select results_eq($$ select * from public.period_bounds(25, '2026-12-25') $$,
  $$ values ('2026-12-25'::date, '2027-01-24'::date) $$, 'payday period on the start day, across a year end');
select results_eq($$ select * from public.period_bounds(1, '2027-02-28') $$,
  $$ values ('2027-02-01'::date, '2027-02-28'::date) $$, 'February period ends on the 28th');

-- ---------------------------------------------------------------------------
-- As user A
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select is((select count(*)::int from public.transactions), 4, 'A sees only their own transactions');
select is((select count(*)::int from public.pockets), 2, 'A sees only their own pockets');
select is((select count(*)::int from public.accounts), 1, 'A sees only their own accounts');
select is((select count(*)::int from public.profiles), 1, 'A sees only their own profile');

select throws_ok($$
  insert into public.pockets (user_id, name) values ('00000000-0000-0000-0000-00000000000b', 'Sneaky')
$$, '42501', null, 'A cannot create a pocket for B');
select throws_ok($$
  insert into public.pockets (user_id, name, is_system) values ('00000000-0000-0000-0000-00000000000a', 'Fake other', true)
$$, 'P0001', null, 'A cannot create a second system pocket');
select throws_ok($$
  update public.transactions set amount = 0 where id = '30000000-0000-0000-0000-00000000000a'
$$, '42501', null, 'A cannot change a transaction amount');
select throws_ok($$
  update public.transactions set pocket_id = '20000000-0000-0000-0000-00000000000b'
  where id = '30000000-0000-0000-0000-00000000000a'
$$, '23503', null, 'A cannot file a transaction into B''s pocket');

select lives_ok($$
  update public.transactions set pocket_id = (select id from public.pockets where is_system), category_source = 'manual'
  where id = '30000000-0000-0000-0000-0000000000a2'
$$, 'A can move their own transaction to another pocket');

select results_eq($$
  select spent, remaining, is_over from public.pocket_period_summary('2026-12-01', '2026-12-31')
  where name = 'Food'
$$, $$ values (60.00::numeric, 40.00::numeric, false) $$,
  'pocket summary counts only this period''s spend in the pocket');

select throws_ok($$ delete from public.pockets where is_system $$, 'P0001', null,
  'the Other pocket cannot be deleted');
select throws_ok($$ update public.pockets set archived_at = now() where is_system $$, 'P0001', null,
  'the Other pocket cannot be archived');

delete from public.pockets where id = '20000000-0000-0000-0000-00000000000a';
select is((select count(*)::int from public.transactions t join public.pockets p on p.id = t.pocket_id
  where p.is_system and t.kind = 'spend'), 3,
  'deleting a pocket moves its transactions to Other');

-- B's data is untouched by A's delete (checked as owner below).
reset role;
select is((select count(*)::int from public.transactions where pocket_id = '20000000-0000-0000-0000-00000000000b'), 1,
  'B''s transactions are untouched');

-- ---------------------------------------------------------------------------
-- Signed out
-- ---------------------------------------------------------------------------
set local role anon;
select throws_ok($$ select count(*) from public.transactions $$, '42501', null,
  'signed-out users cannot read transactions');
select throws_ok($$ select count(*) from public.pockets $$, '42501', null,
  'signed-out users cannot read pockets');

reset role;
select * from finish();
rollback;
