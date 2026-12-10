#!/usr/bin/env bash
# Turns on (or rotates the secret for) the 2-hourly Endute sync on the linked project.
# Generates a random shared secret and stores it in two places, never printing it:
#   - Edge Function secret SYNC_CRON_SECRET (sync-endute checks it)
#   - Vault secrets sync_cron_secret + sync_endute_url (pg_cron sends them)
set -euo pipefail
cd "$(dirname "$0")/.."

ref=$(cat supabase/.temp/project-ref 2>/dev/null || true)
if [[ -z "$ref" ]]; then
  echo "Not linked to a Supabase project (supabase link)." >&2
  exit 1
fi
url="https://${ref}.supabase.co/functions/v1/sync-endute"
secret=$(openssl rand -hex 32)

supabase secrets set "SYNC_CRON_SECRET=${secret}" >/dev/null
echo "Set Edge Function secret SYNC_CRON_SECRET."

sql="do \$\$
declare s text := '${secret}'; u text := '${url}';
begin
  if exists (select 1 from vault.secrets where name = 'sync_cron_secret') then
    perform vault.update_secret((select id from vault.secrets where name = 'sync_cron_secret'), s);
  else
    perform vault.create_secret(s, 'sync_cron_secret');
  end if;
  if exists (select 1 from vault.secrets where name = 'sync_endute_url') then
    perform vault.update_secret((select id from vault.secrets where name = 'sync_endute_url'), u);
  else
    perform vault.create_secret(u, 'sync_endute_url');
  end if;
end \$\$;"
supabase db query --linked "$sql" >/dev/null
echo "Stored sync_cron_secret and sync_endute_url in Vault."
unset secret sql
echo "Done. The job 'endute-sync-every-2h' runs at 7 minutes past every second hour (UTC)."
