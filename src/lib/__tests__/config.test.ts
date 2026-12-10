import { parseConfig } from '../config';

describe('parseConfig', () => {
  it('accepts real values', () => {
    const r = parseConfig({
      EXPO_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co',
      EXPO_PUBLIC_SUPABASE_ANON_KEY: 'eyJhbGciOi',
    });
    expect(r).toEqual({
      ok: true,
      config: { supabaseUrl: 'https://abc.supabase.co', supabaseAnonKey: 'eyJhbGciOi' },
    });
  });

  it('reports missing values', () => {
    const r = parseConfig({});
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.missing).toEqual([
        { key: 'EXPO_PUBLIC_SUPABASE_URL', reason: 'is missing' },
        { key: 'EXPO_PUBLIC_SUPABASE_ANON_KEY', reason: 'is missing' },
      ]);
    }
  });

  it('treats the .env.example placeholders as not set', () => {
    const r = parseConfig({
      EXPO_PUBLIC_SUPABASE_URL: 'https://YOUR-PROJECT.supabase.co',
      EXPO_PUBLIC_SUPABASE_ANON_KEY: 'REPLACE_ME_SUPABASE_ANON_KEY',
    });
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(r.missing.map((m) => m.reason)).toEqual([
        'is still the placeholder',
        'is still the placeholder',
      ]);
  });
});
