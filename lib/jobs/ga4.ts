// Google Analytics 4 traffic for Next.js frontends and Shopify stores (sites without Pressable stats).
// GA4_SERVICE_ACCOUNT_JSON = path to a service account key with Viewer access on each property.
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { SiteConfig } from '../config';
import { addEvent } from '../db';

const b64url = (s: string) => Buffer.from(s).toString('base64url');

async function accessToken(sa: { client_email: string; private_key: string }) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({
    iss: sa.client_email, scope: 'https://www.googleapis.com/auth/analytics.readonly',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  }));
  const sig = crypto.createSign('RSA-SHA256').update(`${head}.${claim}`).sign(sa.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${sig}` }),
  });
  if (!r.ok) throw new Error(`Google auth failed: ${r.status}`);
  return (await r.json()).access_token as string;
}

export async function runGa4(sites: SiteConfig[]) {
  const keyPath = process.env.GA4_SERVICE_ACCOUNT_JSON;
  const targets = sites.filter((s) => s.enabled && s.ga4_property);
  if (!keyPath || !targets.length) return { skipped: 'GA4 not configured' };
  const tok = await accessToken(JSON.parse(readFileSync(keyPath, 'utf8')));
  for (const s of targets) {
    try {
      const r = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${s.ga4_property}:runReport`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dateRanges: [{ startDate: '7daysAgo', endDate: 'yesterday' }, { startDate: '14daysAgo', endDate: '8daysAgo' }],
          metrics: [{ name: 'activeUsers' }, { name: 'screenPageViews' }],
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error?.message || String(r.status));
      // Two date ranges: GA4 returns one row per range, tagged date_range_0 / date_range_1.
      const val = (range: string, i: number) =>
        Number(j.rows?.find((row: any) => row.dimensionValues?.[0]?.value === range)?.metricValues?.[i]?.value ?? 0);
      addEvent(s.key, 'ga4', 'ga4_traffic', {
        users_7d: val('date_range_0', 0), views_7d: val('date_range_0', 1),
        users_prev_7d: val('date_range_1', 0), views_prev_7d: val('date_range_1', 1),
      });
    } catch (e: any) {
      addEvent(s.key, 'ga4', 'job_error', { message: e.message });
    }
  }
  return { sites: targets.length };
}
