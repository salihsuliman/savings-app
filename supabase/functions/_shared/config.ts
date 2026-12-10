/**
 * Reads every server secret once. A missing value, or one that still starts with
 * REPLACE_ME_, counts as not configured. Never log or return the values themselves.
 */

export const DEFAULT_CATEGORISE_MODEL = 'claude-haiku-5-5';

export type FeatureFlags = {
  bankSync: boolean;
  webhooks: boolean;
  aiCategorisation: boolean;
};

export type ServerConfig = {
  supabaseUrl: string | null;
  serviceRoleKey: string | null;
  enduteApiKey: string | null;
  enduteWebhookSecret: string | null;
  anthropicApiKey: string | null;
  categoriseModel: string;
  /** Shared secret pg_cron sends to sync-endute (x-sync-secret). */
  syncCronSecret: string | null;
  /** Local development only: serve synthetic fixtures when the Endute key isn't set. */
  useFixtures: boolean;
  features: FeatureFlags;
};

type EnvGetter = (name: string) => string | undefined;

export function isConfigured(value: string | undefined | null): value is string {
  if (value === undefined || value === null) return false;
  const v = value.trim();
  return v.length > 0 && !v.startsWith('REPLACE_ME_') && !v.includes('YOUR-PROJECT');
}

function read(get: EnvGetter, name: string): string | null {
  const v = get(name);
  return isConfigured(v) ? v.trim() : null;
}

export function loadConfig(get: EnvGetter = (n) => Deno.env.get(n)): ServerConfig {
  const enduteApiKey = read(get, 'ENDUTE_API_KEY');
  const enduteWebhookSecret = read(get, 'ENDUTE_WEBHOOK_SECRET');
  const anthropicApiKey = read(get, 'ANTHROPIC_API_KEY');
  return {
    supabaseUrl: read(get, 'SUPABASE_URL'),
    serviceRoleKey: read(get, 'SUPABASE_SERVICE_ROLE_KEY'),
    enduteApiKey,
    enduteWebhookSecret,
    anthropicApiKey,
    categoriseModel: read(get, 'CATEGORISE_MODEL') ?? DEFAULT_CATEGORISE_MODEL,
    syncCronSecret: read(get, 'SYNC_CRON_SECRET'),
    useFixtures: get('ENDUTE_USE_FIXTURES') === 'true' && enduteApiKey === null,
    features: {
      bankSync: enduteApiKey !== null,
      // A webhook is only useful when bank sync can actually run.
      webhooks: enduteWebhookSecret !== null && enduteApiKey !== null,
      aiCategorisation: anthropicApiKey !== null,
    },
  };
}
