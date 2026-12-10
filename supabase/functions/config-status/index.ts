import { loadConfig } from '../_shared/config.ts';

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

/** Reports which features have their secrets set, as booleans only. Never returns key values. */
export function handler(req: Request, get?: (n: string) => string | undefined): Response {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  const { features } = loadConfig(get);
  return new Response(JSON.stringify(features), { headers });
}

if (import.meta.main) {
  Deno.serve((req) => handler(req));
}
