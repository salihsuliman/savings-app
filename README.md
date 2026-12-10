# Savings (rework)

Personal budgeting app: Expo + Supabase, bank data from Endute Connect, spending sorted into pockets by Claude Haiku.
The previous Plaid version lives on `main`; this rebuild is on `rework/endute-supabase`.

## Setup

1. `npm install`
2. `cp .env.example .env` and `cp supabase/functions/.env.example supabase/functions/.env`, then fill in what you have.
   Placeholders are fine: the app shows "not set up" states instead of crashing.
3. `npm run check:env` lists every key as set, placeholder or missing (values are never printed).
4. Server secrets go to Supabase with `supabase secrets set NAME=value`, then redeploy functions. No app release needed.

## Commands

| Command                            | What it does                                         |
| ---------------------------------- | ---------------------------------------------------- |
| `npm run ios` / `npm run android`  | Build and run the development build                  |
| `npm start`                        | Metro bundler for the dev build                      |
| `npm run check`                    | Typecheck, lint, Jest, Deno function tests           |
| `scripts/maestro-matrix.sh phase0` | Maestro flows across the device and text-size matrix |

Progress notes for each phase are in `docs/rework-log.md`.
