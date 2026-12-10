#!/usr/bin/env node
// Lists every key as set, placeholder or missing. Never prints values.
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const parse = (path) => {
  if (!existsSync(path)) return null;
  const out = {};
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
  return out;
};
const status = (v) =>
  v === undefined || v.trim() === ''
    ? 'missing'
    : v.startsWith('REPLACE_ME_') || v.includes('YOUR-PROJECT')
      ? 'placeholder'
      : 'set';

const appKeys = ['EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_ANON_KEY'];
const fnKeys = [
  'ENDUTE_API_KEY',
  'ENDUTE_WEBHOOK_SECRET',
  'ANTHROPIC_API_KEY',
  'CATEGORISE_MODEL',
  'SYNC_CRON_SECRET',
];

const rows = [];
const appEnv = parse('.env');
for (const k of appKeys)
  rows.push(['app .env', k, appEnv ? status(appEnv[k]) : 'missing (no .env)']);
const fnEnv = parse('supabase/functions/.env');
for (const k of fnKeys)
  rows.push(['functions .env (local)', k, fnEnv ? status(fnEnv[k]) : 'missing (no file)']);

// Remote secrets: `supabase secrets list` prints names and digests only, never values.
let remote = null;
try {
  remote = execFileSync('supabase', ['secrets', 'list', '--output', 'json'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    timeout: 30000,
  });
  // The CLI returns a sha256 digest per secret, so placeholders can be spotted without the value.
  const digests = new Map(JSON.parse(remote).map((s) => [s.name, s.value]));
  const sha = (v) => createHash('sha256').update(v).digest('hex');
  for (const k of fnKeys) {
    const d = digests.get(k);
    const st = !d ? 'missing' : d === sha(`REPLACE_ME_${k}`) ? 'placeholder' : 'set';
    rows.push(['supabase secrets (remote)', k, st]);
  }
} catch {
  rows.push(['supabase secrets (remote)', '(all)', 'could not check (not linked or offline)']);
}

const w = [0, 1].map((i) => Math.max(...rows.map((r) => r[i].length)));
for (const [where, key, st] of rows)
  console.log(`${where.padEnd(w[0])}  ${key.padEnd(w[1])}  ${st}`);
