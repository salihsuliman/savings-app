/**
 * The saved copy of Home, Pockets and Accounts, so the app opens on the last known numbers and
 * refreshes behind them. Stays on the phone, in the app's private storage, and belongs to one
 * user: it's dropped when someone else signs in and wiped on sign-out.
 */
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { QueryClient, type QueryKey } from '@tanstack/react-query';

const KEY = 'query-cache';
/** Raise when the shape of a cached query changes, so old copies are thrown away. */
const VERSION = 1;
const WEEK = 7 * 24 * 60 * 60_000;

export function createQueryClient() {
  return new QueryClient({
    // Kept in memory as long as on disk, or the saved copy would be dropped on loading.
    defaultOptions: { queries: { staleTime: 30_000, retry: 1, gcTime: WEEK } },
  });
}

/** Summaries only. The full transaction list and single transactions are always fetched. */
export function shouldSave(key: QueryKey): boolean {
  if (key[0] === 'transactions') return key[1] === 'recent';
  return ['accounts', 'pockets', 'period'].includes(String(key[0]));
}

export function persistOptions(userId: string | null) {
  return {
    persister: createSyncStoragePersister({ storage: localStorage, key: KEY }),
    maxAge: WEEK,
    buster: `${VERSION}:${userId ?? 'signed-out'}`,
    dehydrateOptions: {
      shouldDehydrateQuery: (q: { queryKey: QueryKey; state: { status: string } }) =>
        q.state.status === 'success' && shouldSave(q.queryKey),
    },
  };
}

/** Forget everything in memory and on disk. */
export function wipe(client: QueryClient) {
  client.clear();
  localStorage.removeItem(KEY);
}
