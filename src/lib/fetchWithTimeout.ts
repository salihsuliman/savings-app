/** Give up on a server that never answers, so a screen shows "try again" instead of loading forever. */
const NORMAL_MS = 15_000;
/** Edge Functions do real work: a sync talks to every bank. */
const FUNCTION_MS = 90_000;

export const fetchWithTimeout: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : 'url' in input ? input.url : String(input);
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, url.includes('/functions/v1/') ? FUNCTION_MS : NORMAL_MS);
  init?.signal?.addEventListener('abort', abort);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    init?.signal?.removeEventListener('abort', abort);
  }
};
