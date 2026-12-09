// End-to-end test against the built app (run `npm run build` first, then `npm test`).
// Uses a temporary data folder and a fake local website, so it never touches your real data or sites.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const PORT = 3999, TOKEN = 'test-token', SECRET = 'test-secret';
const base = `http://127.0.0.1:${PORT}`;
let fake, app;

before(async () => {
  fake = http.createServer((req, res) => {
    if (req.url === '/down') { res.writeHead(503); return res.end('maintenance'); }
    res.writeHead(200); res.end('<h1>Welcome to Demo</h1>');
  });
  await new Promise((r) => fake.listen(0, r));
  const fp = fake.address().port;

  const dataDir = mkdtempSync(path.join(tmpdir(), 'ting-e2e-'));
  mkdirSync(path.join(dataDir, 'seed'));
  writeFileSync(path.join(dataDir, 'sites.config.json'), JSON.stringify({ sites: [
    { key: 'demo', name: 'Demo WordPress', platform: 'wordpress', environment: 'production', url: `http://127.0.0.1:${fp}/`, expect: 'Welcome', secret: SECRET },
    { key: 'broken', name: 'Broken Next.js', platform: 'nextjs-headless', environment: 'production', url: `http://127.0.0.1:${fp}/down` },
  ] }));

  try { await fetch(base); throw new Error(`port ${PORT} is already in use`); } catch (e) { if (e.message.includes('in use')) throw e; }
  app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
    detached: true,
    env: { ...process.env, DATA_DIR: dataDir, TING_API_TOKEN: TOKEN, JOBS_ENABLED: 'false', PRESSABLE_CLIENT_ID: '' },
    stdio: 'ignore',
  });
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(base)).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('app did not start');
});

after(() => {
  // A negative pid (process group) does not work on Windows, so kill the process tree there.
  try {
    if (process.platform === 'win32') spawn('taskkill', ['/pid', String(app.pid), '/T', '/F'], { stdio: 'ignore' });
    else process.kill(-app.pid);
  } catch {}
  fake?.close();
});

const sign = (b, s) => crypto.createHmac('sha256', s).update(b).digest('hex');
const ingest = (b, sig) => fetch(`${base}/api/ingest`, { method: 'POST', body: b, headers: { 'Content-Type': 'application/json', 'X-Ting-Signature': sig } });
const api = (p, init = {}) => fetch(`${base}${p}`, { ...init, headers: { Authorization: `Bearer ${TOKEN}`, ...(init.headers || {}) } });

test('plugin events with a valid signature are stored', async () => {
  for (const evt of [
    { site: 'demo', type: 'health', data: { wp_version: '6.9', php_version: '8.2.28', plugin_updates: [{ name: 'Yoast SEO' }, { name: 'WPForms' }] } },
    { site: 'demo', type: 'form_submission', data: { provider: 'wpforms', form: 'Contact' } },
    { site: 'demo', type: 'order_created', data: { order_id: '101', total: 2499.5, currency: 'INR' } },
  ]) {
    const b = JSON.stringify(evt);
    assert.equal((await ingest(b, sign(b, SECRET))).status, 202);
  }
});

test('bad signatures and unknown sites are refused', async () => {
  const b = JSON.stringify({ site: 'demo', type: 'health', data: {} });
  assert.equal((await ingest(b, sign(b, 'wrong'))).status, 401);
  const o = JSON.stringify({ site: 'nope', type: 'health', data: {} });
  assert.equal((await ingest(o, sign(o, SECRET))).status, 401);
});

test('API needs the token', async () => {
  assert.equal((await fetch(`${base}/api/overview`)).status, 401);
  assert.equal((await fetch(`${base}/api/jobs/uptime`, { method: 'POST' })).status, 401);
});

test('uptime job finds one site up and one down', async () => {
  const r = await (await api('/api/jobs/uptime', { method: 'POST' })).json();
  assert.equal(r.ok, true);
  assert.deepEqual(r.result, { checked: 2, down: 1 });
});

test('pressable job is skipped without keys', async () => {
  const r = await (await api('/api/jobs/pressable', { method: 'POST' })).json();
  assert.equal(r.result.skipped, 'Pressable keys not set');
});

test('overview combines all sources', async () => {
  const { sites } = await (await api('/api/overview')).json();
  const demo = sites.find((s) => s.key === 'demo');
  const broken = sites.find((s) => s.key === 'broken');
  assert.equal(demo.up, true);
  assert.equal(demo.uptime_7d, 100);
  assert.equal(demo.plugin_updates, 2);
  assert.equal(demo.php, '8.2');
  assert.equal(demo.forms_24h, 1);
  assert.equal(demo.orders_24h, 1);
  assert.equal(demo.revenue_24h, 2499.5);
  assert.ok(demo.flags.includes('PHP 8.2'));
  assert.equal(broken.up, false);
  assert.equal(broken.status, 503);
});

test('pages render', async () => {
  // The home page opens the first site's report.
  const home = await fetch(base);
  assert.ok(home.url.endsWith('/sites/demo'));
  const site = (await home.text()).replace(/<!-- -->/g, '');
  assert.match(site, /Demo WordPress/);
  assert.match(site, /Site report/);
  // Form submissions section, fed by the form_submission event ingested above.
  assert.match(site, /Form performance/);
  assert.match(site, /Contact/);
  assert.match(site, /WPForms/);
  assert.equal((await fetch(`${base}/sites/missing`)).status, 404);
});
