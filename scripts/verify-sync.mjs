#!/usr/bin/env node
// Checks the bank sync without showing any bank data.
//   npm run verify:sync            → the linked (real) project. Salih runs this one.
//   npm run verify:sync -- --local → the local stack (synthetic data).
// It calls public.sync_health(), which returns only counts, day spans and flags: no names,
// descriptions, amounts, balances or account identifiers.
import { execFileSync } from 'node:child_process';

const target = process.argv.includes('--local') ? '--local' : '--linked';

let raw;
try {
  raw = execFileSync(
    'supabase',
    ['db', 'query', target, '-o', 'json', 'select public.sync_health() as h'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
} catch (e) {
  console.error(`Could not query the ${target.slice(2)} database.`);
  console.error(
    String(e.stderr ?? e.message)
      .split('\n')
      .slice(0, 3)
      .join('\n'),
  );
  process.exit(2);
}
// The CLI prints a plain array of rows in a normal terminal, but wraps them as
// { boundary, rows, warning } when it detects an AI agent. Accept both.
function parseRows(text) {
  const starts = [text.indexOf('['), text.indexOf('{')].filter((i) => i >= 0);
  if (starts.length === 0) throw new Error('No JSON in supabase output.');
  const parsed = JSON.parse(text.slice(Math.min(...starts)));
  const rows = Array.isArray(parsed) ? parsed : parsed.rows;
  if (!Array.isArray(rows) || rows.length === 0)
    throw new Error('Unexpected supabase output shape.');
  return rows;
}
let h = parseRows(raw)[0].h;
if (typeof h === 'string') h = JSON.parse(h);
if (!h || !Array.isArray(h.accounts)) {
  console.error('sync_health() returned an unexpected shape. Is the Phase 2 migration applied?');
  process.exit(2);
}

const results = [];
const check = (level, ok, label, hint = '') =>
  results.push({ level: ok ? 'PASS' : level, label, hint: ok ? '' : hint });

check(
  'FAIL',
  h.owner_set,
  'A bank owner is set',
  'Sign in to the app once, then run a manual sync.',
);
check(
  'FAIL',
  h.last_success_hours_ago !== null && h.last_success_hours_ago <= 3,
  `Last successful sync within 3 hours (was ${h.last_success_hours_ago ?? 'never'} h ago)`,
  'Check sync_runs.error in the dashboard, or pull to refresh in the app.',
);
check('WARN', h.cron_job, '2-hourly cron job exists', 'Re-run the Phase 2 migration.');
check(
  'WARN',
  h.cron_configured,
  'Cron has its URL and secret in Vault',
  'See "Turning on the 2-hourly sync" in docs/rework-log.md.',
);

const visible = h.accounts.filter((a) => !a.hidden);
check('FAIL', visible.length > 0, `Visible accounts: ${visible.length}`, 'No accounts synced yet.');
const mixed = visible.some((a) => a.sandbox) && visible.some((a) => !a.sandbox);
check(
  'WARN',
  !mixed,
  'No sandbox accounts mixed in with real ones',
  'Unlink the sandbox bank in Endute.',
);

for (const a of visible) {
  const tag = `Account ${a.n} (${a.kind})`;
  check(
    'FAIL',
    a.booked > 0,
    `${tag}: ${a.booked} booked, ${a.pending} pending`,
    'No transactions synced.',
  );
  check(
    'WARN',
    a.has_balance && a.balance_age_hours !== null && a.balance_age_hours <= 24,
    `${tag}: balance present and under 24 h old`,
    'Endute has no recent balance for this account.',
  );
  if (a.kind === 'credit_card' && a.booked > 0) {
    const share = a.positive / a.booked;
    check(
      'FAIL',
      share <= 0.5,
      `${tag}: purchases are negative (${Math.round(share * 100)}% of rows positive)`,
      `Most rows are positive: set amount_sign = ${-a.amount_sign} for this account, then resync.`,
    );
  }
  check(
    'FAIL',
    a.non_negative_spend === 0,
    `${tag}: no spend rows with amount ≥ 0`,
    'Classification bug.',
  );
  check(
    'WARN',
    a.stale_pending === 0,
    `${tag}: no pending rows older than 10 days`,
    `${a.stale_pending} stale.`,
  );
  check(
    'WARN',
    a.possible_dupes === 0,
    `${tag}: no possible duplicates`,
    `${a.possible_dupes} rows share account, date, amount and description. Some may be genuine repeats.`,
  );
  results.push({
    level: 'INFO',
    label: `${tag}: history ${a.history_days} days (Endute offers ${a.available_history_days ?? 'unknown'})`,
    hint: '',
  });
}

const runs = h.runs_24h ?? {};
results.push({
  level: 'INFO',
  label: `Sync runs in the last 24 h: ${
    Object.entries(runs)
      .map(([k, v]) => `${k} ${v}`)
      .join(', ') || 'none'
  }`,
  hint: '',
});

for (const r of results) {
  console.log(`${r.level.padEnd(4)}  ${r.label}${r.hint ? `\n      → ${r.hint}` : ''}`);
}
const fails = results.filter((r) => r.level === 'FAIL').length;
const warns = results.filter((r) => r.level === 'WARN').length;
console.log(`\n${fails} failed, ${warns} warnings (${target.slice(2)} database)`);
console.log(
  'Also compare each balance in the app with your banking app; this script never shows them.',
);
process.exit(fails > 0 ? 1 : 0);
