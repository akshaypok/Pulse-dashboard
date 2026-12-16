// Loads the Pressable snapshot in data/seed/ so the dashboard shows real numbers before any job runs.
// Safe to run again: it replaces earlier seed rows and leaves live data alone.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';

const appDir = process.cwd();
const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.resolve(appDir, '../../data');
mkdirSync(dataDir, { recursive: true });
const eventsFile = process.env.TING_EVENTS || path.join(dataDir, 'events.json');

const seedDir = path.join(dataDir, 'seed');
const files = readdirSync(seedDir).filter((f) => f.endsWith('.json')).sort();
if (!files.length) { console.log('No seed files in data/seed/'); process.exit(0); }

// Only sites listed in sites.config.json are loaded; the snapshot may hold sites you have removed.
const known = new Set(JSON.parse(readFileSync(path.join(dataDir, 'sites.config.json'), 'utf8')).sites.map((s) => s.key));

let rows = existsSync(eventsFile) ? JSON.parse(readFileSync(eventsFile, 'utf8')) : [];
rows = rows.filter((r) => r.source !== 'seed');
let nextId = rows.reduce((m, r) => Math.max(m, r.id), 0) + 1;
const insert = { run: (site, source, type, at, data) => rows.push({ id: nextId++, site, source, type, at, data: JSON.parse(data) }) };
let n = 0;
for (const f of files) {
  const snap = JSON.parse(readFileSync(path.join(seedDir, f), 'utf8'));
  for (const s of snap.sites) {
    if (!known.has(s.key)) continue;
    if (s.hosting) { insert.run(s.key, 'seed', 'hosting', snap.taken_at, JSON.stringify(s.hosting)); n++; }
    if (s.traffic) { insert.run(s.key, 'seed', 'traffic', snap.taken_at, JSON.stringify(s.traffic)); n++; }
    if (s.backup_at) { insert.run(s.key, 'seed', 'backup', s.backup_at, JSON.stringify({ from: 'snapshot' })); n++; }
  }
  console.log(`${f}: ${snap.sites.length} sites`);
}
writeFileSync(eventsFile, JSON.stringify(rows));
console.log(`Loaded ${n} events into ${path.relative(appDir, eventsFile)}`);
