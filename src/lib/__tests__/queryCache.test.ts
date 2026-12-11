import { createQueryClient, persistOptions, shouldSave, wipe } from '../queryCache';

const store = new Map<string, string>();
beforeAll(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    },
  });
});

it('saves the summaries, not the full list or single transactions', () => {
  expect(shouldSave(['accounts', 'overview'])).toBe(true);
  expect(shouldSave(['pockets', 'summary', '2026-12-01', '2026-12-31'])).toBe(true);
  expect(shouldSave(['transactions', 'recent', 6])).toBe(true);
  expect(shouldSave(['transactions', 'feed', {}])).toBe(false);
  expect(shouldSave(['transactions', 'detail', 'x'])).toBe(false);
  expect(shouldSave(['config-status'])).toBe(false);
});

it('belongs to one user', () => {
  expect(persistOptions('a').buster).not.toBe(persistOptions('b').buster);
  expect(persistOptions('a').buster).not.toBe(persistOptions(null).buster);
});

it('wipes memory and disk', () => {
  const client = createQueryClient();
  client.setQueryData(['accounts', 'overview'], [1]);
  store.set('query-cache', 'saved');
  wipe(client);
  expect(client.getQueryData(['accounts', 'overview'])).toBeUndefined();
  expect(store.has('query-cache')).toBe(false);
});
