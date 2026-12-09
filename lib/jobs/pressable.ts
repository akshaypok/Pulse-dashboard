// READ-ONLY. Pulls hosting data from the Pressable REST API with GET requests only;
// it never changes anything on Pressable. Off unless PRESSABLE_CLIENT_ID and PRESSABLE_CLIENT_SECRET are set.
// API reference: https://my.pressable.com/documentation/api/
import type { SiteConfig } from '../config';
import { addEvent } from '../db';

const BASE = 'https://my.pressable.com';

async function token() {
  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: process.env.PRESSABLE_CLIENT_ID!,
    client_secret: process.env.PRESSABLE_CLIENT_SECRET!,
  });
  const r = await fetch(`${BASE}/auth/token`, { method: 'POST', body }); // issues a read token, changes nothing
  if (!r.ok) throw new Error(`Pressable auth failed: ${r.status}`);
  return (await r.json()).access_token as string;
}

async function get(path: string, tok: string) {
  const r = await fetch(`${BASE}/v1${path}`, { headers: { Authorization: `Bearer ${tok}` }, cache: 'no-store' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`GET ${path}: ${r.status} ${j.message || ''}`);
  return j.data; // { message, data, errors }
}

export async function runPressable(sites: SiteConfig[]) {
  if (!process.env.PRESSABLE_CLIENT_ID || !process.env.PRESSABLE_CLIENT_SECRET) return { skipped: 'Pressable keys not set' };
  const tok = await token();
  const targets = sites.filter((s) => s.enabled && s.pressable_id);
  let errors = 0;
  for (const s of targets) {
    try {
      const site = await get(`/sites/${s.pressable_id}`, tok);
      addEvent(s.key, 'pressable', 'hosting', {
        state: site.state, php: site.phpVersion, edge_cache: site.edgeCache,
        files_bytes: site.fileSystemUsageBytes, db_bytes: site.databaseUsageBytes,
      });
      const pv = site.pageViews || {};
      addEvent(s.key, 'pressable', 'traffic', {
        views_yesterday: pv.yesterday?.views ?? null, views_this_month: pv.currentMonth?.views ?? null,
        views_last_month: pv.lastMonth?.views ?? null, views_prior_month: pv.twoMonthsAgo?.views ?? null,
        visitors_last_month: pv.lastMonth?.people ?? null,
      });
      const backups = await get(`/sites/${s.pressable_id}/backups`, tok);
      if (Array.isArray(backups) && backups[0]?.timestamp) {
        const [y, m, d, h, mi] = String(backups[0].timestamp).split('-').map(Number); // "2026-12-08-09-00" UTC
        addEvent(s.key, 'pressable', 'backup', { points: backups.length }, new Date(Date.UTC(y, m - 1, d, h, mi)).toISOString());
      }
      const plugins = await get(`/sites/${s.pressable_id}/plugins`, tok).catch(() => null); // needs plugin permission
      if (Array.isArray(plugins)) {
        addEvent(s.key, 'pressable', 'plugins', {
          total: plugins.length,
          updates: plugins.filter((p: any) => p.update === 'available').map((p: any) => ({ name: p.title || p.name, current: p.version, new: p.update_version })),
        });
      }
    } catch (e: any) {
      errors++;
      addEvent(s.key, 'pressable', 'job_error', { message: e.message });
    }
  }
  return { sites: targets.length, errors };
}
