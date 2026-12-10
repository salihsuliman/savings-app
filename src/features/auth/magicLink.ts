import * as Linking from 'expo-linking';
import { z } from 'zod';

import type { DB } from '@/lib/supabase';

export const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address');

/** Where the magic link sends the user back to: the app's /auth/callback route. */
export function authRedirectUrl(): string {
  return Linking.createURL('/auth/callback');
}

export async function sendMagicLink(supabase: DB, rawEmail: string) {
  const parsed = emailSchema.safeParse(rawEmail);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0].message };
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data,
    options: { emailRedirectTo: authRedirectUrl() },
  });
  if (error) return { ok: false as const, error: friendlyAuthError(error.message) };
  return { ok: true as const, email: parsed.data };
}

/** Reads the PKCE code (or an error) from the callback URL's query string. */
export function parseCallbackParams(params: Record<string, string | string[] | undefined>) {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const code = one(params.code);
  const error = one(params.error_description) ?? one(params.error);
  if (error) return { kind: 'error' as const, message: error.replace(/\+/g, ' ') };
  if (code) return { kind: 'code' as const, code };
  return { kind: 'missing' as const };
}

export function friendlyAuthError(message: string): string {
  if (/rate limit|too many/i.test(message))
    return 'Too many attempts. Wait a minute and try again.';
  if (/redirect/i.test(message))
    return "The sign-in link couldn't be created. Check the app's redirect URL in Supabase.";
  if (/network|fetch/i.test(message)) return "Can't reach the server. Check your connection.";
  return message;
}
