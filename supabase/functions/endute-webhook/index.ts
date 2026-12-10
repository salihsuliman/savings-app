/**
 * POST /functions/v1/endute-webhook — Endute Connect deliveries.
 * Verifies the signature, records the event once (Endute's id is stable across retries),
 * answers 200 straight away (Endute gives up after 10 s), then syncs in the background.
 * Without ENDUTE_WEBHOOK_SECRET every request is rejected and the 2-hourly cron carries on alone.
 */
import { loadConfig, type ServerConfig } from '../_shared/config.ts';
import { adminClient, json, pickSource, resolveOwner } from '../_shared/runtime.ts';
import { runSync } from '../_shared/sync.ts';
import { accountsToSync, verifyWebhook, WebhookEventSchema } from '../_shared/webhook.ts';

type Background = (p: Promise<unknown>) => void;

const defaultBackground: Background = (p) => {
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(p);
  else p.catch(() => {});
};

export async function handler(
  req: Request,
  config: ServerConfig = loadConfig(),
  background: Background = defaultBackground,
): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!config.features.webhooks || !config.enduteWebhookSecret) {
    return json({ error: 'not_configured' }, 503);
  }

  const rawBody = await req.text();
  const verified = await verifyWebhook({
    secret: config.enduteWebhookSecret,
    rawBody,
    timestamp: req.headers.get('Endute-Webhook-Timestamp'),
    signature: req.headers.get('Endute-Webhook-Signature'),
  });
  if (!verified.ok) return json({ error: verified.reason }, 401);

  let event;
  try {
    event = WebhookEventSchema.parse(JSON.parse(rawBody));
  } catch {
    return json({ error: 'bad_payload' }, 400);
  }

  const db = adminClient(config);
  // Record once. A retry of an event we already have is acknowledged and ignored.
  const { error: insertError } = await db
    .from('webhook_events')
    .insert({ id: event.id, type: event.type, data: event.data });
  if (insertError) {
    if (insertError.code === '23505') return json({ status: 'duplicate' });
    return json({ error: 'storage_failed' }, 500); // non-2xx → Endute retries later
  }

  const targets = accountsToSync(event);
  if (targets === 'none') {
    await db.from('webhook_events').update({ processed_at: new Date().toISOString() }).eq('id', event.id);
    return json({ status: 'recorded' });
  }

  background(
    (async () => {
      let error: string | null = null;
      try {
        const owner = await resolveOwner(db);
        const source = pickSource(config);
        if (!owner) error = 'owner_not_set';
        else if (!source) error = 'not_configured';
        else {
          const result = await runSync({
            db,
            source,
            userId: owner,
            trigger: 'webhook',
            onlyEnduteAccountIds: targets ?? undefined,
          });
          if (result.errors.length) error = result.errors.join(' | ').slice(0, 1000);
        }
      } catch (e) {
        error = e instanceof Error ? e.message : String(e);
      }
      await db
        .from('webhook_events')
        .update({ processed_at: new Date().toISOString(), error })
        .eq('id', event.id);
    })(),
  );
  return json({ status: 'accepted' });
}

if (import.meta.main) {
  Deno.serve((req) => handler(req));
}
