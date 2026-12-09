// Loads the Pressable snapshot in data/seed/ so the dashboard shows real numbers before any job runs.
// Safe to run again: it replaces earlier seed rows and leaves live data alone.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const appDir = process.cwd();
const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.resolve(appDir, '../../data');
mkdirSync(dataDir, { recursive: true });
const db = new DatabaseSync(process.env.TING_DB || path.join(dataDir, 'site-ops.db'));
db.exec(readFileSync(path.join(appDir, 'lib', 'schema.sql'), 'utf8'));

const seedDir = path.join(dataDir, 'seed');
const files = readdirSync(seedDir).filter((f) => f.endsWith('.json')).sort();
if (!files.length) { console.log('No seed files in data/seed/'); process.exit(0); }

// Only sites listed in sites.config.json are loaded; the snapshot may hold sites you have removed.
const known = new Set(JSON.parse(readFileSync(path.join(dataDir, 'sites.config.json'), 'utf8')).sites.map((s) => s.key));

db.exec("DELETE FROM events WHERE source = 'seed'");
const insert = db.prepare('INSERT INTO events (site, source, type, at, data) VALUES (?, ?, ?, ?, ?)');
let n = 0;
db.exec('BEGIN');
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
db.exec('COMMIT');
console.log(`Loaded ${n} events into ${path.relative(appDir, path.join(dataDir, 'site-ops.db'))}`);
