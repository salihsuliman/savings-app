-- Local development seed. Synthetic data only: never real bank data.
-- Applied by `supabase db reset` against the local stack, never against the linked project.
-- Sign in locally as dev@example.test (magic link lands in Inbucket/Mailpit at http://127.0.0.1:54324).

-- GoTrue can't read NULL token columns ("Database error finding user"), so they are ''.
insert into auth.users (id, instance_id, email, aud, role, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, phone_change, phone_change_token, reauthentication_token)
values ('d0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000',
        'dev@example.test', 'authenticated', 'authenticated', now(),
        '{"provider":"email","providers":["email"]}', '{}', now(), now(),
        '', '', '', '', '', '', '', '');

insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at)
values (gen_random_uuid(), 'd0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001',
        '{"sub":"d0000000-0000-0000-0000-000000000001","email":"dev@example.test"}', 'email', now(), now());

update public.profiles set display_name = 'Dev', is_bank_owner = true where id = 'd0000000-0000-0000-0000-000000000001';

insert into public.bank_connections (id, user_id, endute_connection_id, institution, status, consent_renewal_due)
values ('c0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'sandbox_conn_1', 'Sandbox Bank', 'linked', now() + interval '80 days');

insert into public.accounts (id, user_id, connection_id, endute_account_id, institution, name, kind, balance, balance_fetched_at, last_synced_at, sort_order)
values
  ('a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'sandbox_acc_current', 'monzo', 'Current account', 'current', 2410.60, now(), now(), 1),
  ('a0000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'sandbox_acc_joint', 'lloyds', 'Bills account', 'current', 845.12, now(), now(), 2),
  ('a0000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'sandbox_acc_card', 'amex', 'Credit card', 'credit_card', -312.40, now(), now(), 3),
  ('a0000000-0000-0000-0000-000000000004', 'd0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'sandbox_acc_saver', 'amex', 'Saver', 'savings', 5200.00, now(), now(), 4);

-- The synthetic card reports purchases as positive, like some real issuers; amount_sign flips it.
update public.accounts set amount_sign = -1 where id = 'a0000000-0000-0000-0000-000000000003';

insert into public.pockets (id, user_id, name, emoji, color, monthly_budget, description, sort_order)
values
  ('b0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'Food', '🛒', 'green', 400, 'Supermarkets and grocery delivery', 1),
  ('b0000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000001', 'Snacks', '🍫', 'amber', 60, 'Corner shops, vending, coffee', 2),
  ('b0000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000001', 'Transport', '🚆', 'blue', 150, 'Trains, buses, fuel, parking', 3),
  ('b0000000-0000-0000-0000-000000000004', 'd0000000-0000-0000-0000-000000000001', 'Eating out', '🍜', 'rose', 120, 'Restaurants and takeaways', 4);

insert into public.pockets (id, user_id, name, emoji, color, kind, target_amount, linked_account_id, sort_order)
values ('b0000000-0000-0000-0000-000000000010', 'd0000000-0000-0000-0000-000000000001', 'Holiday', '🏝️', 'teal', 'savings', 2000, 'a0000000-0000-0000-0000-000000000004', 20);

-- About two months of synthetic spending, income and transfers.
insert into public.transactions
  (user_id, endute_transaction_id, account_id, booking_date, value_date, amount, raw_amount, description, merchant_name, kind, pocket_id, category_source, categorised_at)
select
  'd0000000-0000-0000-0000-000000000001',
  'seed_' || g || '_' || m.merchant,
  m.account_id,
  (current_date - (g * m.every))::date,
  (current_date - (g * m.every))::date,
  m.amount,
  case when m.account_id = 'a0000000-0000-0000-0000-000000000003' then -m.amount else m.amount end,
  upper(m.merchant) || ' LONDON',
  m.merchant,
  'spend',
  m.pocket_id,
  'rule',
  now()
from generate_series(0, 8) g
cross join (values
  ('Tesco',        -42.18, 7, 'a0000000-0000-0000-0000-000000000001'::uuid, 'b0000000-0000-0000-0000-000000000001'::uuid),
  ('Sainsbury''s', -23.75, 9, 'a0000000-0000-0000-0000-000000000003'::uuid, 'b0000000-0000-0000-0000-000000000001'::uuid),
  ('Pret',          -4.35, 3, 'a0000000-0000-0000-0000-000000000001'::uuid, 'b0000000-0000-0000-0000-000000000002'::uuid),
  ('TfL',           -2.90, 2, 'a0000000-0000-0000-0000-000000000001'::uuid, 'b0000000-0000-0000-0000-000000000003'::uuid),
  ('Dishoom',      -38.00, 12, 'a0000000-0000-0000-0000-000000000003'::uuid, 'b0000000-0000-0000-0000-000000000004'::uuid),
  ('Hardware Shop', -17.49, 15, 'a0000000-0000-0000-0000-000000000002'::uuid, (select id from public.pockets where user_id = 'd0000000-0000-0000-0000-000000000001' and is_system))
) as m(merchant, amount, every, account_id, pocket_id);

insert into public.transactions
  (user_id, endute_transaction_id, account_id, booking_date, amount, raw_amount, description, counterparty, kind)
values
  ('d0000000-0000-0000-0000-000000000001', 'seed_salary_1', 'a0000000-0000-0000-0000-000000000001', date_trunc('month', current_date)::date + 24 - 31, 2800.00, 2800.00, 'SALARY', 'Employer Ltd', 'income'),
  ('d0000000-0000-0000-0000-000000000001', 'seed_salary_2', 'a0000000-0000-0000-0000-000000000001', least(date_trunc('month', current_date)::date + 24, current_date), 2800.00, 2800.00, 'SALARY', 'Employer Ltd', 'income'),
  ('d0000000-0000-0000-0000-000000000001', 'seed_card_repay_out', 'a0000000-0000-0000-0000-000000000002', current_date - 10, -250.00, -250.00, 'AMEX PAYMENT', 'American Express', 'transfer'),
  ('d0000000-0000-0000-0000-000000000001', 'seed_card_repay_in', 'a0000000-0000-0000-0000-000000000003', current_date - 9, 250.00, -250.00, 'PAYMENT RECEIVED - THANK YOU', null, 'transfer'),
  ('d0000000-0000-0000-0000-000000000001', 'seed_to_saver', 'a0000000-0000-0000-0000-000000000001', current_date - 5, -200.00, -200.00, 'TO SAVER', 'Saver', 'transfer'),
  ('d0000000-0000-0000-0000-000000000001', 'seed_refund', 'a0000000-0000-0000-0000-000000000003', current_date - 4, 12.99, -12.99, 'REFUND', 'Online Shop', 'refund');

insert into public.transactions
  (user_id, endute_transaction_id, account_id, booking_date, amount, raw_amount, description, merchant_name, kind, is_pending, pocket_id, category_source)
values
  ('d0000000-0000-0000-0000-000000000001', 'seed_pending_1', 'a0000000-0000-0000-0000-000000000001', current_date, -6.20, -6.20, 'COSTA COFFEE', 'Costa Coffee', 'spend', true,
   (select id from public.pockets where user_id = 'd0000000-0000-0000-0000-000000000001' and is_system), 'none');

insert into public.merchant_rules (user_id, match_key, pocket_id, source)
values
  ('d0000000-0000-0000-0000-000000000001', 'tesco', 'b0000000-0000-0000-0000-000000000001', 'manual'),
  ('d0000000-0000-0000-0000-000000000001', 'pret', 'b0000000-0000-0000-0000-000000000002', 'manual');

insert into public.sync_runs (user_id, started_at, finished_at, trigger, status, accounts_synced, transactions_upserted)
values ('d0000000-0000-0000-0000-000000000001', now() - interval '1 hour', now() - interval '59 minutes', 'manual', 'succeeded', 4, 61);
