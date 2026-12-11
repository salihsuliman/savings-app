import { fetchWithTimeout } from '../fetchWithTimeout';

/** A server that never answers; it only stops when told to. */
const silent = jest.fn(
  (_url: string, init: RequestInit) =>
    new Promise((_, reject) =>
      init.signal!.addEventListener('abort', () => reject(new Error('aborted'))),
    ),
);

beforeEach(() => {
  jest.useFakeTimers();
  globalThis.fetch = silent as unknown as typeof fetch;
});
afterEach(() => jest.useRealTimers());

it('gives up on a silent server after 15 seconds', async () => {
  const request = expect(fetchWithTimeout('https://x/rest/v1/a')).rejects.toThrow('aborted');
  jest.advanceTimersByTime(15_000);
  await request;
});

it('gives a sync longer', async () => {
  let failed = false;
  const request = fetchWithTimeout('https://x/functions/v1/sync-endute').catch(() => {
    failed = true;
  });
  jest.advanceTimersByTime(60_000);
  await Promise.resolve();
  expect(failed).toBe(false);
  jest.advanceTimersByTime(30_000);
  await request;
  expect(failed).toBe(true);
});

it('still lets the caller cancel', async () => {
  const c = new AbortController();
  const request = expect(
    fetchWithTimeout('https://x/rest/v1/a', { signal: c.signal }),
  ).rejects.toThrow('aborted');
  c.abort();
  await request;
});

it('passes a normal answer through', async () => {
  globalThis.fetch = jest.fn().mockResolvedValue('ok');
  await expect(fetchWithTimeout('https://x/rest/v1/a')).resolves.toBe('ok');
});
