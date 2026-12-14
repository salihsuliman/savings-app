# Rework log

One entry per phase: what was built, what was checked, anything deferred.

## Phase 0: Branch, audit and tooling (10 Dec 2026)

**Built**

- Branch `rework/endute-supabase`. The old app was removed in one commit, "Clear old app for rework".
- Fresh Expo app (SDK 57, React Native 0.86, TypeScript strict, Expo Router), set up as a development build with `expo-dev-client`.
- **SDK 57, not 58:** SDK 58 is built against Xcode 27. On this Mac's Xcode 26.3 (Swift 6.2), `expo-modules-jsi` 58.0.24 fails with `sending 'slot' risks causing data races`, and a Swift 5 patch only moved the errors elsewhere. Salih chose SDK 57. Upgrade to 58 once Xcode 27 is installed.
- Bundle id and Android package `com.expo.plaid.rework`, scheme `savingsrework`, so the app installs alongside the old one. (11 Dec 2026: the iOS bundle id is now `com.kerenlabs.savings`; see Phase 3.)
- Folders: `src/app`, `src/features`, `src/components`, `src/theme`, `src/lib`, `supabase/`.
- `supabase init` at the repo root, keeping the existing link to the Savings-app project.
- Config:
  - The app validates `EXPO_PUBLIC_*` with zod (`src/lib/config.ts`). It shows a Setup screen when they are missing.
  - `supabase/functions/_shared/config.ts` turns secrets into feature flags.
  - The `config-status` function returns booleans only.
  - `npm run check:env` reports local `.env` files and remote secrets as set, placeholder or missing. It spots placeholders by sha256 digest, so no value is ever printed.
- Placeholder secrets set on the Supabase project. The app `.env` holds the project URL and anon key.
- Bank logos copied to `assets/banks/`. They are wordmarks, not squares, so `BankLogo` (Phase 3) uses them at 40pt or more and an initial circle below that.

**Device matrix**

- iOS: simulators `Rework-SE3` (iPhone SE 3rd gen) and `Rework-16ProMax`, iOS 26.3.
- Android: `Pixel_10` instead of a Pixel 7. Its screen is effectively the same (1080 px wide, 420 dpi), and `avdmanager` isn't installed to create a Pixel 7.
- `scripts/maestro-matrix.sh <phase> [runs]` runs a phase's flows plus the smoke flow. Screenshots go to `.maestro/screenshots/<phase>/<device>/`.

**Checked**

- `npm run check` passes: typecheck, lint, 3 Jest tests (app config parsing) and 4 Deno tests (secret flags, `config-status` returns booleans only).
- `npm run check:env`: app URL and anon key set. Endute, webhook and Anthropic keys are placeholders, locally and on Supabase.
- Dev builds compile and install on iOS (SE 3rd gen, 16 Pro Max) and Android (Pixel 10).
- Smoke flow, before the gate change below: passed on all four runs in one pass, and screenshots reviewed.
  - One fix came out of the review: the title broke mid-word ("Saving / s") at the largest iOS text size.
  - Headings now cap system scaling at 1.8× with `maxFontScale.heading`. Body text still scales without a limit.

**Verification gate change (10 Dec 2026, Salih)**

- Simulator, screenshot and text-size checks now run once, in a final pass after all features are built (Phase 7), not at the end of every phase.
- Each phase still runs `npm run check` and adds a log entry. New screens still get `testID`s and Maestro flows as they're built, but they're only run in the final pass.

**Deferred**

- Android smoke flow: after Metro was restarted with file watching, the app no longer comes to the front on `launchApp` on the Pixel 10, so the flow fails at "Connect". It passed earlier the same day. To fix in the final pass.
- Expo SDK 58: upgrade once Xcode 27 is installed.
- `config-status` is not deployed yet. It gets deployed with the Phase 1 functions, when Settings starts using it.

## Phase 1: Supabase foundation and Plaid removal (10 Dec 2026)

**Built**

- **Project:** reused Savings-app. It had no tables and no migrations, so there were no old Plaid tables to back up or drop.
- **Migration `20261210120000_core_schema.sql`:**
  - The seven tables, all money as `numeric(14,2)`, each with `created_at`, `updated_at` and an update trigger.
  - Composite foreign keys, so no row can point at another user's account or pocket, even from Edge Functions.
  - A check that only `spend` rows can have a pocket.
  - New-user trigger: creates a profile and the system Other pocket. Other can't be deleted, archived or demoted, and clients can't create a second one.
  - Deleting a pocket moves its transactions to Other.
  - `period_bounds(start_day, date)`, `current_period()`, `pocket_period_summary(start, end)` and the `account_overview` view. All run as the caller, so RLS applies.
  - The three indexes from the plan.
- **RLS and grants:**
  - Signed-in users read only their own rows.
  - The app can edit pockets and merchant rules, a transaction's pocket fields, account display settings and the profile, and nothing else.
  - Bank data is written only by Edge Functions (`service_role`).
  - Signed-out users have no access at all.
  - Every grant is explicit, because the local Postgres image doesn't grant API roles access to new tables by default.
- **Types:** generated into `src/lib/database.types.ts` (`npm run db:types`).
- **Auth:**
  - Email magic link with PKCE, a session gate using Expo Router protected routes, the `/auth/callback` route that exchanges the code, and sign out on Settings.
  - The session is stored with `expo-sqlite` localStorage, per Supabase's Expo guidance, replacing AsyncStorage.
- **Seed:** `supabase/seed.sql` holds synthetic local data only: a dev user, four accounts, four spending pockets plus Other, a Holiday savings bucket and about 60 transactions.

**Checked**

- `npm run check`: typecheck, lint, Jest 10 tests (config, email validation, callback parsing) and Deno 4 tests, all pass.
- `npm run test:db` against the local stack, 24 pgTAP tests pass:
  - user isolation on every table;
  - cross-user links rejected;
  - amounts can't be edited;
  - the Other pocket rules;
  - deleting a pocket moves its transactions to Other;
  - period maths, including the year end and February;
  - pocket summary sums;
  - signed-out users denied.
- Seed totals checked against a hand count: Food in December £131.86 (2 × £42.18 + 2 × £23.75), card spend £85.50, with the refund and the card repayment left out.
- Migration pushed to Savings-app. The tables, view, trigger and 16 policies are present. Grants for the API roles are identical to local (59 entries, none for signed-out users).
- The repo search for "plaid" finds no Plaid code, packages or env vars. The remaining hits:
  - the plan's bundle id, `com.expo.plaid.rework` (iOS renamed to `com.kerenlabs.savings` on 11 Dec 2026; the Android package still uses the old id);
  - two documentation lines about the old version.
    Renaming the bundle id is Salih's call.

**Needs Salih**

- Supabase dashboard, Auth, URL Configuration: add `savingsrework://**` to Redirect URLs, or the magic link can't return to the app.
- Once your account exists, optionally turn off new sign-ups (Auth, Providers, Email). RLS already keeps any other account away from your data.

**Notes**

- Local stack: Storage is off in `config.toml`. CLI 2.109.1 pairs a Postgres image whose storage schema its own Storage image can't read, and the app doesn't use Storage.
- The CLI's cached remote versions (`supabase/.temp/*-version`) held tags that don't exist (`postgrest v17.1`), so they were moved aside. `supabase link` rewrites them.
- `supabase test db --linked` can't load pgTAP through the CLI. The remote check is the grants comparison above.
- Typed routes (`.expo/types`) are generated when Metro starts. On a fresh clone, run `npm start` once before `npm run typecheck`.

## Phase 2: Endute sync (10 Dec 2026)

**Built**

- Migration `20261210150000_endute_sync.sql`. It aligns the schema with the Endute Connect API (from its OpenAPI spec):
  - the 7 real connection statuses, plus `expires_at`;
  - account metadata (`masked_identifier`, `consent_renewal_due`, history depth);
  - account kind `other` for loans, investments and unknown types, which start hidden;
  - extra transaction fields;
  - `is_sandbox` everywhere.
- The same migration adds:
  - `profiles.is_bank_owner`: the one user the Endute key's data belongs to. The first and only user is set automatically.
  - `webhook_events` (dedupe on event id, service role only).
  - `upsert_endute_transactions()`. Bank fields refresh on every sync, the user's pocket choice is kept, pending rows are replaced, and a row that stops being spend loses its pocket.
  - `set_transaction_kinds()`.
  - `sync_health()`: aggregates only.
  - The pg_cron job `endute-sync-every-2h` (07 past every second hour, UTC). It calls `sync-endute` through pg_net, using a URL and secret from Vault.
- Edge Functions:
  - `sync-endute`. Called by cron (shared secret) or by the signed-in owner (JWT). It walks connections, accounts, balances, then transactions from the last booked date minus 5 days, following `next` links with `include_pending=true`. It writes one `sync_runs` row per run. Without a key it records `not_configured`.
  - `endute-webhook`. Verifies `v1=` HMAC-SHA256 of `{timestamp}.{body}` in constant time and rejects anything over 300 s old. Records the event once, answers 200 at once, then syncs only the affected accounts in the background. Closed (503) until both the webhook secret and the Endute key are set.
- `_shared/endute.ts`: a typed client.
  - zod schemas from the OpenAPI spec. Anything undocumented stops the sync with `EnduteSchemaError` (a plan stop condition).
  - Retries 429s after Retry-After.
  - Never sends the key to a `next` link on another origin.
- `_shared/normalise.ts`: amounts as integer pence (no float drift), with `amount_sign` applied.
- `_shared/classify.ts`: spend, income, transfer or refund, without AI.
  - Own-account pairs (opposite amounts on two accounts within 3 days) are transfers.
  - One-sided rules cover card repayments, Monzo pot moves, savings moves and payments naming one of your own accounts.
  - A refund is money in at the same merchant on the same account, within 90 days of the purchase, for no more than it cost.
- Fixtures: `supabase/fixtures/endute/`, synthetic and generated by `scripts/gen-endute-fixtures.py`. Three sandbox accounts and 97 transactions, paged at 40 so the cursor chain is exercised. Local dev uses them when `ENDUTE_USE_FIXTURES=true` and the key is a placeholder. A deployed function never uses them.

**Gate**

- `npm run check`: typecheck and lint clean, Jest 10/10, Deno 42/42. Covers amounts, kinds and transfer detection (16 cases), webhook signatures (9) and the client (8). `deno lint` is clean.
- `npm run test:db`: 38/38 (14 new):
  - no duplicates after two syncs;
  - stale pending row removed;
  - pocket choice survives a resync;
  - only one bank owner;
  - signed-in users can't call the sync functions or read webhook events.
- `npm run test:sync-local`: 5/5 end-to-end on the local stack.
  - A fixture sync, then a resync: 97 rows, no duplicates, each fixture's expected kind, and balances to the penny.
  - Pending replacement.
  - A schema mismatch stops the sync.
  - HTTP auth for both functions.
  - Webhook dedupe.
- Remote:
  - Migration pushed. All three functions deployed.
  - Live endpoints refuse unauthenticated calls; the webhook is closed.
  - The cron secret was set with `npm run setup:cron`. A manual trigger reached `sync-endute` through pg_cron and pg_net and was accepted: it returned `owner_not_set`, because no one has signed in yet.
- No real bank data was touched. Device checks wait for Phase 7.

**Needs Salih** (in this order)

1. Sign in to the app once. That makes you the bank owner. Then consider turning off sign-ups.
2. In the Endute portal, link the **Endute Sandbox Bank**. Create an API key, then run it yourself: `! supabase secrets set ENDUTE_API_KEY=edk_…`. I never see the key.
3. Run `npm run sync:now`, wait a few seconds, then run it once more, so the second run checks the duplicate handling.
4. Run `npm run verify:sync`. It should be all PASS on sandbox data.
5. Unlink the sandbox bank and link your real banks. Then run `npm run sync:now` twice and `npm run verify:sync` again.
   - Compare each balance (Supabase Table editor, `accounts`) with your banking apps.
   - If verify says a card's purchases are positive, set that account's `amount_sign` to -1 and sync again.
   - Add the PASS/FAIL lines to this log. Leave out balances.
6. Webhooks (optional; the 2-hourly cron works without them):
   - Add the endpoint `https://mbstobzxxweaysejoxjv.supabase.co/functions/v1/endute-webhook` in the Endute portal.
   - Run `! supabase secrets set ENDUTE_WEBHOOK_SECRET=whsec_…`.
   - Send a test event from the portal. A `webhook.test` row should appear in `webhook_events`.

**Sandbox result (10 Dec 2026)**

`verify:sync` on the linked project after the Endute Sandbox Bank was linked: **0 failed, 0 warnings**.

- Three accounts: savings (71 transactions), credit card (942), current (886). Each has a balance and 703 to 730 days of history.
- Card purchases are negative (3% of card rows positive, which are repayments and refunds).
- After a further sync: same counts and no possible duplicates.
- A full first sync takes a few seconds. While it runs, `verify:sync` shows `running 1`.
- 11 Dec 2026: after you linked your real banks, the sandbox data was deleted from the linked project at your request. It was matched only by the `is_sandbox` flag: 1 connection, 3 accounts and 1,899 transactions. None remain.

**Stop condition hit, then fixed (11 Dec 2026)**

- After you linked your real banks, every sync failed. Endute sent `status: null` for 2 real accounts, but its OpenAPI spec says the field is a required, non-null string. The sync's schema check stopped each run before anything was written (10 failed runs).
- I reported it, and you approved the fix: account `status` is now nullable. It is stored for reference only. Everything else stays strict. A test covers it, and both functions were redeployed.
- The next sync succeeded with no errors: 7 accounts, 3,408 transactions written. (I checked only how the run ended; you run `verify:sync` on the real data.)
- The spec also marks `consent_renewal_due` and `oldest_booking_date` as never null, while their descriptions say they can be. The code already accepts null for both.

**Real banks (11 Dec 2026)**

- `verify:sync`: 0 failed. The warnings were only possible duplicates, and all 12 groups (25 rows) carry different bank transaction ids, so they are genuine repeats.
- Endute's portal has no documented way to remove the sandbox bank, and its API is read-only, so the sandbox came back on the next sync. The sync now ignores sandbox records (`sandbox: true`) whenever at least one real bank is linked. With no real bank linked, the sandbox still works for testing. Covered by a new end-to-end test. Sandbox rows were deleted again: 1 connection, 3 accounts and 1,899 transactions.
- When two connections share a bank, accounts now attach to the `linked` one. Lloyds has a failed first connection in `error` status alongside the working one. Before this fix, the account match depended on the order Endute listed them in.
- After the redeploy: the sync succeeded with 4 real accounts (American Express: 2 cards; Lloyds: current account and card) and no sandbox rows.
- Still with Salih: compare balances; link Monzo and HSBC if wanted; check one recent purchase on the card with only 7 transactions (43% of its rows are positive, which passes but on a small sample). Ask Endute support to remove the sandbox and the failed Lloyds connections (optional).

**Notes and assumptions**

- Endute's account record doesn't say which connection it belongs to. Accounts are matched to connections by institution name, which is fine with one connection per bank.
- The sign of card purchases is undocumented, so `amount_sign` stays as the per-account safeguard. `verify:sync` flags a card whose rows are mostly positive.
- Pending ids aren't stable (documented). Each sync deletes that account's pending rows not in the latest response, so a booked row never sits beside its old pending twin. Any doubles left are counted in `verify:sync` as "possible duplicates".
- Functions read `supabase/functions/deno.json` as their import map, set per function in `config.toml`. Without it, deploy can't resolve `@supabase/supabase-js`.

## Phase 3: Design system and core screens (11 Dec 2026)

**Built**

- Tokens:
  - 10 preset pocket colours, bank brand colours, warning and error tints.
  - A rule that rows stack the amount under the name above 1.6× text size.
  - A contrast test that holds every pair to WCAG AA (4.5:1). It caught two near-misses (the green for money in, and the pale accent background), which were adjusted.
- Components:
  - `Money`: pence set smaller at display size, word joiners so an amount never wraps mid-number, a spoken label.
  - `TransactionRow`, `DayHeader`, `AccountCard`, `PocketTile` (budget left, or the word "over" as well as red).
  - `BankLogo`: the wordmark on a white plate at 40 pt and up, otherwise an initial in the bank's colour.
  - `MerchantLogo`: an initial-letter fallback.
  - `Card`, `ProgressBar`, `StatusPill`, `EmptyState`, `ErrorState`, `Skeleton` (still when reduced motion is on).
- Navigation: tabs for Home, Transactions and Accounts (JS `Tabs`, SF Symbols / Material icons via `expo-symbols`). Settings opens from the header. The Transaction sheet is a form sheet (75% and full height).
- Home:
  - Total balance (current plus savings) and "£X left for N days" with a bar once pockets have budgets.
  - Account cards in bank colours. Credit cards show spend this period instead of a balance.
  - A "You spent this month" gradient card, recent transactions, and "Updated N min ago".
  - Tapping a card opens Transactions filtered to that account.
- Transactions:
  - FlashList 2 (JS only, no rebuild), 100 rows a page.
  - Grouped by day with the day's spending, or money in on days with no spending.
  - Debounced search over merchant, description and counterparty. The input is sanitised before it reaches the PostgREST filter.
  - Filter chips by account and by pocket.
- Transaction sheet: amount, date, account, type, pocket and how it was sorted, bank description, counterparty, bank category, and a pending marker. Moving between pockets comes in Phase 4.
- Accounts:
  - Banks grouped by connection, with a plain-words status and what to do about it.
  - A renewal warning 14 days before consent is due.
  - Each account's type, last 4 digits, balance (cards as "owed") and "Updated" time, with a "Show on Home" switch.
  - A sync card with the last sync time, "Sync now", and "Manage banks in Endute", which opens the portal in an in-app browser and syncs when you come back.
- Pull-to-refresh on every screen calls `sync-endute` with the user's session, then reloads. Problems show as a dismissible notice with plain wording.
- Loading skeletons, and empty and error states (with retry) on every screen.
- Seed fixes:
  - The dev user now has the token columns GoTrue needs (`''`, not NULL). Before this, local magic-link sign-in failed with "Database error finding user".
  - The second seeded salary no longer lands in the future.

**Gate** (device and screenshot checks wait for Phase 7, as agreed)

- `npm run check`: typecheck and lint clean, Jest 76/76 (45 new: formatting, grouping, search, banks, home numbers, contrast, components), Deno 43/43.
- `npm run test:db`: 38/38. `npm run test:sync-local`: 6/6.
- Every screen's query was run against the local stack as the synthetic dev user, through RLS: feed, detail, search, account and pocket filters, overview, connections, last sync. A signed-out client is refused.
- Maestro flows `phase3-home`, `phase3-transactions` and `phase3-accounts` are written, with appId `com.kerenlabs.savings`. They run in Phase 7, which also needs a sign-in helper flow.
- Real data: by our data rule I didn't view it. Salih checks the screens on the phone.

**Notes**

- 11 Dec 2026, from the TestFlight-readiness session at Salih's request:
  - The iOS bundle id is now `com.kerenlabs.savings` (team KERENLABS LTD), with `eas.json` added.
  - The Android package is unchanged (`com.expo.plaid.rework`).
  - The existing dev build has the old id, so run `npm run ios` once. The new build installs as a separate app, so you sign in again.
- No new native modules in Phase 3. FlashList 2 is pure JS; `expo-image`, `expo-symbols` and `expo-web-browser` were already in the build.
- Merchant logos show initials until a logo service is chosen. That is a stop-and-ask point in the plan; see "Needs Salih".
- Known gap: changing an account's `amount_sign` only re-signs transactions in the next sync's overlap window. Phase 4 adds a database trigger to re-sign the whole history when it changes.

**Needs Salih**

- Rebuild with `npm run ios` (new bundle id), sign in, and check Home, Transactions and Accounts against your banking apps.
- Merchant logos: choose one.
  - Keep the initials (free, private).
  - Use a logo service. It would receive the shop domains you buy from (e.g. `tesco.com`), which says something about your spending, and may cost a little.

## Kitty: name, logo and icon (11 Dec 2026)

- The app is called Kitty. The logo is a cat-eared money pot with a coin and three pocket bars; sources are in `assets/brand/`.
- Installed on Salih's iPhone 16 as a Release build, signed with automatic provisioning under team L42L7YBYTV.

## Phase 4: Pockets (11 Dec 2026)

**Built**

- Database (`20261211160000_pockets.sql`, pushed):
  - `sort_new_spend` trigger: every spending row gets a pocket, from a merchant rule or else Other. It only fills empty pockets, so it never overrides a choice. It runs inside the existing sync, so no function needed redeploying.
  - `merchant_key()` and a generated `transactions.merchant_key` column. It's the SQL twin of `merchantKey()` in `normalise.ts`; both are tested on the same cases.
  - `move_transaction()`: the move, the rule and any past rows change in one step. `merchant_match_count()` supplies the number in the offer. `reorder_pockets()` saves the order.
  - Pending payments: Endute gives a payment a new id when it clears, and a sync replaces pending rows, so a pocket chosen by hand would have been lost. The sync now carries it over (same account, merchant and amount, within 7 days).
  - Changing `accounts.amount_sign` re-signs that account's whole history (the Phase 3 known gap).
- Pockets tab: two-column grid (one column at very large text), new pocket, reorder with arrows (works with VoiceOver), archived pockets with Restore, and a note when AI sorting is off.
- Pocket screen: amount left or over, progress bar, "Goes here every time" merchants with a remove button, and all its transactions.
- Pocket form: name, icon, one of 10 colours, optional budget, optional description for the AI. Archive asks first.
- Home: the pocket grid.
- Transaction sheet: Move → pick a pocket → "Every time from Tesco" or "Just this one". "Every time" can also move the other existing transactions from that merchant; ones placed by hand stay put.

**Gate** (device and screenshot checks wait for Phase 7, as agreed)

- `npm run check`: typecheck and lint clean, Jest 104/104, Deno 43/43. `npm run test:db`: 68/68. `npm run test:sync-local`: 6/6.
- Done-when, on local synthetic data through the app's own calls: pocket totals match a hand count, and a move updates both pockets at once.
- Done-when, on real data (counts and pass/fail only): 1,260 of 1,260 spending rows have a pocket, and 0 pocket totals differ from the hand count. A sync after the push succeeded.
- The over-budget red was 4.47:1 on indigo tiles, so it's now #BF2626; a test covers every pocket colour.
- Maestro flow `phase4-pockets` is written, to run in Phase 7.

**Decisions**

- The plan had every move write a rule. At Salih's request the app asks each time instead.
- "Apply to past transactions" was planned for Phase 5; it's here because it's part of the same question.
- A rule names exactly what it matches: a PayPal payment says "Every time from Paypal", because the key ignores what follows the `*`.
- Pockets can be archived, not deleted, in the app.

**Known limits**

- A hand-picked pocket on a pending payment is lost if the bank renames the merchant as it clears, or if the pending row disappears one sync before the booked one arrives.
- Only spending goes into pockets. Refunds don't reduce a pocket's total.

## Phase 5: AI categorisation (dropped, 11 Dec 2026)

- Salih decided the app doesn't need AI sorting for now, so Phase 5 is skipped. Spending is sorted by "every time" merchant rules; everything else goes to Other.
- Nothing was deployed or pushed. The unfinished code is in a local git stash named "Phase 5 AI sorting (scrapped 11 Dec 2026, unfinished)".
- "Apply to past transactions", planned for this phase, was already built in Phase 4.
- The app no longer mentions AI sorting on the Pockets screen or the pocket form.

## Phase 6: Savings buckets, renewals, dark mode and polish (11 Dec 2026)

**Built**

- Savings buckets:
  - Migration `20261211200000_savings.sql` (pushed): a `savings_entries` table with RLS, `savings_summary()`, and a rule that an account feeds only one bucket.
  - Progress comes from a linked current or savings account's balance, or from money logged by hand. No money moves.
  - The finish date uses the pace of the last 90 days. It needs 14 days of history first, and the opening amount isn't counted as pace.
  - A Savings section on the Pockets tab and on Home, a bucket screen, and forms to create, edit and log money.
- Bank renewals:
  - A banner on Home from 10 days before access ends, or when a bank stops syncing. Tapping it opens Endute and syncs on return.
  - Local notifications 10 days and 1 day before, at 10 am. Off until the user turns them on, on Accounts or in Settings. Cancelled on sign-out.
- Dark mode: follows the phone. Components read colours through `useTheme` / `makeStyles` (`src/theme/theme.ts`); `tokens.ts` holds both palettes.
- Polish: haptics on saves, moves, reordering and a finished refresh. Progress bars slide to their new value, or jump when reduced motion is on.
- Bank logos were done in Phase 3. No card art was supplied, so cards keep the bank's colour.

**Gate** (device and screenshot checks wait for Phase 7, as agreed)

- `npm run check`: typecheck and lint clean, Jest 142/142, Deno 43/43. `npm run test:db`: 81/81. `npm run test:sync-local`: 6/6.
- Every text colour is tested at 4.5:1 or better in light and dark, on every surface and pocket colour it appears on.
- The app's savings calls were run against local synthetic data through RLS: 8/8.
- Maestro flow `phase6-savings` is written, to run in Phase 7 in both modes.

**Notes**

- New native modules: `expo-notifications` and `expo-haptics`, so this needs a new native build.
- `expo-notifications` always adds Apple's push entitlement. The reminders are local, so `plugins/without-push.js` removes it and the App ID needs no push capability. The plugin is listed in `app.json`, which is still uncommitted with the TestFlight session's changes: **commit `app.json` before building from a clean checkout.**
- The renewal warning on Accounts was 14 days; it's now 10, the same as the banner and reminder.
- `expo-doctor` says SDK 57 wants Xcode 26.4 or newer; this Mac has 26.3. Builds work so far.

## Phase 7: Hardening (11 Dec 2026)

**Found and fixed on devices**

- **New pocket and new bucket crashed the app** (Phases 4 and 6). The React Compiler reads `pocket.id` while rendering, so a handler written as `pocket!.id` broke when there was no pocket yet. Jest ran uncompiled code, so it missed it; `jest.config.js` now compiles tests as the phone does, and a test reproduces the crash.
- Signing out left data in memory. It's now wiped from memory and disk.
- A server that never answered left screens loading forever. Requests now give up after 15 seconds (90 for a sync).
- An error screen with "Try again" replaces the app closing on an unexpected error.
- Forms: the number pad hid Save, and at large text sizes the field being typed in.
- Archiving left the form open.
- Very large text: the "New bucket" link ran off screen, and long savings names broke mid-word.
- Android at large text: icons were cropped (an expo-symbols flaw; see `src/components/Icon.tsx`) and a tab label was cut off.
- VoiceOver no longer reads decorative logo letters.

**Added**

- Home, Pockets and Accounts open from a saved copy on the phone, then refresh. Summaries only, one user's, dropped after a week.
- `scripts/maestro-matrix.sh` signs in by itself and refuses any build that isn't pointed at local data. See `docs/testing.md`.
- `docs/rework-comparison.md`.

**Gate**

- Code: typecheck and lint clean, Jest 154/154, Deno 43/43, database 81/81, local sync 6/6.
- Devices, on local made-up data, five flows each: iPhone SE 5/5, iPhone 16 Pro Max 5/5, the same in dark mode 5/5, Android (Pixel 10, 2x text) 5/5, iPhone SE at the largest text 4/5. The fifth reached its last step; every stop was the test tapping something covered by the keyboard or tab bar, fixed in the flow but not re-run end to end.
- Speed: 2,561 rows scroll and page in with no blank rows. Home opened with the server paused.
- Pixel 10 rather than Pixel 7: no Pixel 7 emulator is installed. Emoji show as "?" in the iOS 26.3 simulator, in Safari too; they're fine on Android.
- VoiceOver itself wasn't run. Labels and contrast are covered by tests.

**Done when:** Salih has used it for a week of real spending.

## Feedback from real use (11 Dec 2026)

Salih asked for three things. Migration `20261211220000_home_choices.sql` (pushed).

- **Any transaction can go in a pocket or savings bucket**, moves between your own accounts included, with the same "Every time / Just this one" choice.
  - Moves and money in stay out of pockets unless put there. They can be taken out again; spending can't, because it always has a pocket.
  - A rule applies only to the kind of transaction it came from, so "every time" for money sent to Sam doesn't catch money Sam sends back.
  - Money that comes back into a pocket lowers its total, so a refund can now be set against the pocket it belongs to.
  - A bucket that follows an account's balance can't take transactions, because the balance already includes them.
  - Syncs used to strip pockets from anything that wasn't spending; they now leave the user's choices alone.
- **Customise Home** (from Home's header or the button at the bottom): hide a card, or show it without its amount; switch off whole sections. Hidden cards are left out of Total balance. Their spending now counts in "You spent", which it didn't before.
- **"Count as spent"** on each pocket, there or in the pocket's form. Off leaves it out of "You spent" and out of "left for N days". Savings buckets never count. The card says what's left out.

Checked: Jest 158/158, database 105/105, and the new `choices` device flow on iPhone SE and 16 Pro Max.

## Staying current, and transactions by month (11 Dec 2026)

Salih noticed pulling down didn't bring the newest transactions. Syncing worked; Endute's API only serves the copy it already holds and never triggers a bank fetch, and pending transactions are off until switched on per account in its dashboard. Salih has those steps.

- Kitty now refreshes when opened or returned to, and asks Endute again if it's been 10 minutes (`useAutoSync`). Before, it kept showing what it had until pulled down.
- Accounts says when Kitty last checked and, separately, when a bank last sent something new. "Last synced just now" hid that difference.
- Webhooks: `ENDUTE_WEBHOOK_SECRET` is now set and the endpoint answers 401 to an unsigned request, as it should. No delivery has arrived yet.
- Transactions shows one month at a time, starting with this one: arrows, a list of months, All time, and the month's total. Searching covers every month. The choice resets when the app closes.

Checked: Jest 163/163. Device flow `months` on iPhone SE (normal and largest text) and 16 Pro Max.

## Months everywhere (11 Dec 2026)

At Salih's request, every list of transactions now shows a month at a time: Home's Recent, each pocket and each savings bucket, as well as Transactions.

- Each place keeps its own month and starts on the current one. Home's "See all" carries its month over.
- A pocket's total and progress follow the month. "All time" shows the total with no budget, since a budget is for one month. Past months are measured against today's budget, because old budgets aren't kept.
- A bucket's saved total stays the whole amount; the month applies to what went in and out.

Checked: Jest 163/163; device flows on iPhone SE (with the older pocket and savings flows) and 16 Pro Max.

## Hiding transactions (11 Dec 2026)

Salih asked to hide transactions such as card repayments, and future ones like them. Migration `20261211230000_hide_transactions.sql` (pushed).

- **Hide** on any transaction: "Every time: <name>" or "Just this one", optionally with the others already there (on by default for moves between accounts, off for spending, which changes past totals).
- Hidden transactions leave every list and every total (pockets, "You spent", card spend, savings buckets). Balances come from the bank and don't change.
- **Settings → Hidden transactions** (also a Hidden chip in Transactions) lists them by month, with the "hidden every time" names. Opening one brings it back, alone or with all like it.
- Matching uses the same name and kind as pocket rules. On real data, the 82 transfers have 9 names and no changing reference numbers, so "every time" should hold.

Checked: database 126/126, Jest 168/168, device flow `hide`. The `choices` flow failed afterwards because an earlier run had left a card hidden in the local test data.

## Splash screen, renaming, pocket breakdown (13 Dec 2026)

Requested by Salih. Migration `20261213120000_names_and_breakdown.sql` (pushed).

- **Splash screen:** the icon and the name "Kitty" on the app's own background (light #F7F7FA, dark #0E0F13), so it fades straight into the app. It stays up until Kitty has its saved copy (3 seconds at most), so there's no spinner in between. The config is in `app.json` (still uncommitted) and needs a native rebuild.
- **Rename:** any transaction can get its own name, every time or just this one, and renaming the past ones starts on. Search finds the new names, and the bank's name still shows on the transaction. "Use the bank's name" undoes it. Rules are written only through `rename_transaction()`.
- **Breakdown:** each pocket shows its spending grouped by name for the chosen month, biggest first, with a bar for each. User names group together, so several petrol stations renamed "Petrol" make one line. Hidden transactions are left out.
- **Pocket and bucket screens:** "Goes here every time" and the description moved to the edit screens, opened from an Edit button in the header.
- Fixed: with the keyboard open, the first tap on a button in the transaction sheet only closed the keyboard.

Checked: database 143/143, Jest 173/173, device flows on iPhone SE (all ten) and 16 Pro Max (`names`).

## A calmer look, an animated splash, and search everywhere (13–14 Dec 2026)

Salih asked for the whole app to look agency-made without changing what it does ("Calm & premium"), an animated splash ("Coin drops in"), bank cards that match their logos, and search on every list of transactions. No database changes.

- **Type and colour:** Inter for text and Inter Tight for numbers and headings (`@expo-google-fonts`, loaded while the splash is up). Quieter neutrals (light #F5F5F7, dark #0A0A0C), the same indigo, soft shadows instead of borders, 22-point corners, a 20-point gutter. Contrast tests still hold every pair to 4.5:1.
- **Components:** cards, buttons (pills), section headings, progress bars that spring, press feedback (`Tappable`), outline tab icons, white pocket tiles with an emoji badge and a thin bar, a quieter transaction row. Every animation is skipped with Reduce Motion. All testIDs and accessibility labels are unchanged.
- **Bank cards:** each card is the colour of its own logo's background, with text in whichever of dark or white reads better. The logo files carried a Display P3 colour profile, so iOS drew them in a different green than the card; they're now plain sRGB, and the card colours were sampled from them (Lloyds #12B779, Monzo #FF4F42, Amex #006CB8, HSBC white).
- **Animated splash:** the native splash is now its first frame (the pot with empty bars, no coin, no name). `AnimatedSplash` draws the same frame on top and, once Kitty is ready, drops the coin in, fills the bars, fades in "Kitty" and fades into the app, about 1.4 seconds. Reduce Motion gives a short fade. It owns hiding the native splash, so it never shows a missing layer.
- **Search everywhere:** Home's Recent, each pocket, each savings bucket, Transactions and Hidden have the same search field (`features/transactions/Search.tsx`). A search looks through every month; a pocket's hero stays on the chosen month and its breakdown steps aside while searching. Home shows the best eight matches and "See all results" carries the search to Transactions.
- **Very large text:** the search field and filter chips stop growing at 1.6×, and big amounts and pocket tile labels at 1.8×, as iOS does with its own search bars and large titles. Rows and body text still scale fully.
- **Tests:** new flows `tour` (screenshots of every screen) and `search`. iOS only for now: no Android runs.

Checked: Jest 173/173, database 143/143, edge functions 43, typecheck and lint clean. Device flows (all 12, including `search`): iPhone 16 Pro Max light and dark, and iPhone SE, all pass. iPhone SE at the largest accessibility text size: 6 of 12 fail, all at tapping a transaction or reading results. On that screen the fixed search field, month bar and filters leave the list almost no room, so the first row sits under the tab bar. That needs a layout change (letting those controls scroll away at very large sizes), not just a test change. Splash recorded on the simulator in light and dark. Installed on the iPhone 16 (Release, real project).
