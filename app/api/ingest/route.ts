// Receives signed events from the WordPress plugin (plugins/wordpress/ting-site-ops).
import crypto from 'node:crypto';
import { loadSites } from '@/lib/config';
import { addEvent } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED = new Set(['health', 'update_applied', 'form_submission', 'order_created', 'order_status']);

function validSignature(raw: string, sig: string | null, secret?: string) {
  if (!sig || !secret) return false;
  const expected = Buffer.from(crypto.createHmac('sha256', secret).update(raw).digest('hex'));
  const got = Buffer.from(sig);
  return expected.length === got.length && crypto.timingSafeEqual(expected, got);
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 256 * 1024) return Response.json({ error: 'too large' }, { status: 413 });
  let evt: any;
  try { evt = JSON.parse(raw); } catch { return Response.json({ error: 'bad json' }, { status: 400 }); }

  const site = loadSites().find((s) => s.key === evt.site);
  if (!site || !validSignature(raw, req.headers.get('x-ting-signature'), site.secret)) {
    return Response.json({ error: 'bad signature' }, { status: 401 });
  }
  if (!ALLOWED.has(evt.type)) return Response.json({ error: 'unknown type' }, { status: 400 });

  const at = evt.at && !Number.isNaN(Date.parse(evt.at)) ? new Date(evt.at).toISOString() : new Date().toISOString();
  addEvent(site.key, 'wp-plugin', evt.type, evt.data ?? {}, at);
  return Response.json({ ok: true }, { status: 202 });
}
