# Rework log

One entry per phase: what was built, what was checked, anything deferred.

## Phase 0: Branch, audit and tooling (10 Dec 2026)

**Built**

- Branch `rework/endute-supabase`. The old app was removed in one commit, "Clear old app for rework".
- Fresh Expo app (SDK 57, React Native 0.86, TypeScript strict, Expo Router), set up as a development build with `expo-dev-client`.
- **SDK 57, not 58:** SDK 58 is built against Xcode 27. On this Mac's Xcode 26.3 (Swift 6.2), `expo-modules-jsi` 58.0.24 fails with `sending 'slot' risks causing data races`, and a Swift 5 patch only moved the errors elsewhere. Salih chose SDK 57. Upgrade to 58 once Xcode 27 is installed.
- Bundle id and Android package `com.expo.plaid.rework`, scheme `savingsrework`, so the app installs alongside the old one.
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
  - the plan's bundle id, `com.expo.plaid.rework`;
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
