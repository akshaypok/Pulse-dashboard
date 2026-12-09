// Checks every enabled site: HTTP status, response time and SSL expiry.
import tls from 'node:tls';
import type { SiteConfig } from '../config';
import { addEvent } from '../db';

function sslDaysLeft(hostname: string): Promise<number | null> {
  return new Promise((resolve) => {
    const sock = tls.connect({ host: hostname, port: 443, servername: hostname, timeout: 8000 }, () => {
      const cert = sock.getPeerCertificate();
      sock.end();
      resolve(cert?.valid_to ? Math.floor((Date.parse(cert.valid_to) - Date.now()) / 864e5) : null);
    });
    sock.on('error', () => resolve(null));
    sock.on('timeout', () => { sock.destroy(); resolve(null); });
  });
}

export async function checkUrl(url: string, expect?: string) {
  const start = performance.now();
  try {
    const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'TingSiteOps/0.1 uptime' }, cache: 'no-store' });
    const ms = Math.round(performance.now() - start);
    let ok = r.status < 400;
    if (ok && expect) ok = (await r.text()).includes(expect);
    return { url, ok, status: r.status, ms };
  } catch (e: any) {
    return { url, ok: false, status: null, ms: Math.round(performance.now() - start), error: e?.name === 'TimeoutError' ? 'timeout' : String(e?.cause?.code || e?.message) };
  }
}

export async function runUptime(sites: SiteConfig[]) {
  const targets = sites.filter((s) => s.enabled && (s.url || s.frontend_url));
  let down = 0;
  await Promise.all(targets.map(async (s) => {
    const urls = [s.frontend_url || s.url, s.frontend_url ? s.url : null, s.health_url].filter(Boolean) as string[];
    const results = await Promise.all(urls.map((u, i) => checkUrl(u, i === 0 ? s.expect : undefined)));
    const ok = results.every((r) => r.ok);
    const host = new URL(urls[0]).hostname;
    const local = urls[0].startsWith('http://') || host === 'localhost' || host === '127.0.0.1';
    const ssl = local ? null : await sslDaysLeft(host);
    if (!ok) down++;
    addEvent(s.key, 'uptime', 'uptime_check', { ok: ok ? 1 : 0, status: results[0].status, ms: results[0].ms, ssl_days_left: ssl, checks: results });
  }));
  return { checked: targets.length, down };
}
