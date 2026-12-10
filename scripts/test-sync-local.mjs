#!/usr/bin/env node
// Runs the end-to-end sync test against the LOCAL Supabase stack only.
// Reads the local URL and service key from `supabase status` and passes them via env,
// never printing them.
import { execFileSync, spawnSync } from 'node:child_process';

let status;
try {
  status = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
} catch {
  console.error('Local Supabase is not running. Start it with: supabase start');
  process.exit(1);
}
const env = Object.fromEntries(
  status
    .split('\n')
    .map((l) => /^([A-Z_]+)="?(.*?)"?$/.exec(l.trim()))
    .filter(Boolean)
    .map((m) => [m[1], m[2]]),
);
const url = env.API_URL;
if (!url || !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
  console.error('Refusing to run: the Supabase URL is not local.');
  process.exit(1);
}
const res = spawnSync(
  'deno',
  [
    'test',
    '--allow-env',
    '--allow-read',
    '--allow-net=127.0.0.1,localhost',
    '--config',
    'supabase/functions/deno.json',
    'supabase/functions/_shared/sync.integration.test.ts',
  ],
  {
    stdio: 'inherit',
    env: { ...process.env, SYNC_IT_SUPABASE_URL: url, SYNC_IT_SERVICE_ROLE_KEY: env.SERVICE_ROLE_KEY },
  },
);
process.exit(res.status ?? 1);
