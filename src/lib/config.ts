import { z } from 'zod';

/** Placeholder values from .env.example count as "not set". */
const isPlaceholder = (value: string) =>
  value.startsWith('REPLACE_ME_') || value.includes('YOUR-PROJECT');

const envSchema = z.object({
  EXPO_PUBLIC_SUPABASE_URL: z
    .string()
    .url()
    .refine((v) => !isPlaceholder(v), 'is still the placeholder'),
  EXPO_PUBLIC_SUPABASE_ANON_KEY: z
    .string()
    .min(1)
    .refine((v) => !isPlaceholder(v), 'is still the placeholder'),
});

export type AppConfig = {
  supabaseUrl: string;
  supabaseAnonKey: string;
};

export type ConfigResult =
  { ok: true; config: AppConfig } | { ok: false; missing: { key: string; reason: string }[] };

type RawEnv = Record<string, string | undefined>;

export function parseConfig(env: RawEnv): ConfigResult {
  const result = envSchema.safeParse({
    EXPO_PUBLIC_SUPABASE_URL: env.EXPO_PUBLIC_SUPABASE_URL ?? '',
    EXPO_PUBLIC_SUPABASE_ANON_KEY: env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  });
  if (result.success) {
    return {
      ok: true,
      config: {
        supabaseUrl: result.data.EXPO_PUBLIC_SUPABASE_URL,
        supabaseAnonKey: result.data.EXPO_PUBLIC_SUPABASE_ANON_KEY,
      },
    };
  }
  const missing = new Map<string, string>();
  for (const issue of result.error.issues) {
    const key = String(issue.path[0]);
    const raw = env[key];
    if (!missing.has(key)) {
      missing.set(key, raw ? issue.message : 'is missing');
    }
  }
  return { ok: false, missing: [...missing].map(([key, reason]) => ({ key, reason })) };
}

// Expo inlines EXPO_PUBLIC_* only when accessed as literal property names.
export const appConfig = parseConfig({
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
  EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
});
