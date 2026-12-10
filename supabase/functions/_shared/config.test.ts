import { assertEquals } from '@std/assert';

import { handler } from '../config-status/index.ts';
import { DEFAULT_CATEGORISE_MODEL, isConfigured, loadConfig } from './config.ts';

const env = (vars: Record<string, string>) => (n: string) => vars[n];

Deno.test('placeholders and blanks count as not configured', () => {
  assertEquals(isConfigured(undefined), false);
  assertEquals(isConfigured(''), false);
  assertEquals(isConfigured('   '), false);
  assertEquals(isConfigured('REPLACE_ME_ENDUTE_API_KEY'), false);
  assertEquals(isConfigured('https://YOUR-PROJECT.supabase.co'), false);
  assertEquals(isConfigured('edk_live_123'), true);
});

Deno.test('all placeholders: every feature off, default model', () => {
  const c = loadConfig(
    env({
      ENDUTE_API_KEY: 'REPLACE_ME_ENDUTE_API_KEY',
      ENDUTE_WEBHOOK_SECRET: 'REPLACE_ME_ENDUTE_WEBHOOK_SECRET',
      ANTHROPIC_API_KEY: 'REPLACE_ME_ANTHROPIC_API_KEY',
    }),
  );
  assertEquals(c.features, { bankSync: false, webhooks: false, aiCategorisation: false });
  assertEquals(c.categoriseModel, DEFAULT_CATEGORISE_MODEL);
});

Deno.test('webhooks need both the secret and the Endute key', () => {
  const c = loadConfig(env({ ENDUTE_WEBHOOK_SECRET: 'whsec_x' }));
  assertEquals(c.features.webhooks, false);
  const d = loadConfig(env({ ENDUTE_WEBHOOK_SECRET: 'whsec_x', ENDUTE_API_KEY: 'edk_x' }));
  assertEquals(d.features, { bankSync: true, webhooks: true, aiCategorisation: false });
});

Deno.test('config-status returns booleans only, never values', async () => {
  const res = handler(
    new Request('http://localhost/config-status'),
    env({ ENDUTE_API_KEY: 'edk_secret_value', ANTHROPIC_API_KEY: 'sk-ant-secret' }),
  );
  const text = await res.text();
  assertEquals(JSON.parse(text), { bankSync: true, webhooks: false, aiCategorisation: true });
  assertEquals(text.includes('secret'), false);
});
