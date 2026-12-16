import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config';

export interface EventRow { site: string; source: string; type: string; at: string; data: Record<string, any> }

function open() {
  mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(process.env.TING_DB || path.join(DATA_DIR, 'site-ops.db'));
  db.exec(readFileSync(path.join(process.cwd(), 'lib', 'schema.sql'), 'utf8'));
  return db;
}

// One connection per server process (survives hot reload in dev).
const g = globalThis as unknown as { __tingDb?: DatabaseSync };
/** Opened on first use, so nothing touches the disk at build time. */
export function getDb(): DatabaseSync {
  return g.__tingDb ?? (g.__tingDb = open());
}

export function addEvent(site: string, source: string, type: string, data: object, at = new Date().toISOString()) {
  getDb().prepare('INSERT INTO events (site, source, type, at, data) VALUES (?, ?, ?, ?, ?)')
    .run(site, source, type, at, JSON.stringify(data));
}

export function latest(site: string, type: string): (Record<string, any> & { at: string }) | null {
  const r = getDb().prepare('SELECT at, data FROM events WHERE site = ? AND type = ? ORDER BY at DESC LIMIT 1').get(site, type) as any;
  return r ? { at: r.at, ...JSON.parse(r.data) } : null;
}

export function count(site: string, type: string, sinceIso: string): number {
  return (getDb().prepare('SELECT COUNT(*) AS n FROM events WHERE site = ? AND type = ? AND at >= ?').get(site, type, sinceIso) as any).n;
}

export function sumField(site: string, type: string, field: string, sinceIso: string): number {
  const r = getDb().prepare(`SELECT SUM(json_extract(data, '$.' || ?)) AS s FROM events WHERE site = ? AND type = ? AND at >= ?`)
    .get(field, site, type, sinceIso) as any;
  return r.s || 0;
}

export function uptimePct(site: string, sinceIso: string): number | null {
  const r = getDb().prepare(`SELECT COUNT(*) AS n, SUM(json_extract(data, '$.ok')) AS up FROM events
    WHERE site = ? AND type = 'uptime_check' AND at >= ?`).get(site, sinceIso) as any;
  return r.n ? Math.round((r.up / r.n) * 10000) / 100 : null;
}

export function recent(site: string | null, limit = 50): EventRow[] {
  return (getDb().prepare('SELECT site, source, type, at, data FROM events WHERE (?1 IS NULL OR site = ?1) ORDER BY at DESC, id DESC LIMIT ?2')
    .all(site, limit) as any[]).map((r) => ({ ...r, data: JSON.parse(r.data) }));
}

/** All events of the given types for one site since a date, oldest first. */
export function since(site: string, types: string[], sinceIso: string): EventRow[] {
  const marks = types.map(() => '?').join(', ');
  return (getDb().prepare(`SELECT site, source, type, at, data FROM events WHERE site = ? AND type IN (${marks}) AND at >= ? ORDER BY at, id`)
    .all(site, ...types, sinceIso) as any[]).map((r) => ({ ...r, data: JSON.parse(r.data) }));
}

const marks = (xs: unknown[]) => xs.map(() => '?').join(', ') || "''";
const siteFilter = (keys?: string[]) => (keys ? ` AND site IN (${marks(keys)})` : '');

/** Events per UTC day ("YYYY-MM-DD" → count) for the given types, optionally limited to some sites. */
export function dailyCounts(types: string[], sinceIso: string, keys?: string[]): Map<string, number> {
  const rows = getDb().prepare(`SELECT substr(at, 1, 10) AS d, COUNT(*) AS n FROM events WHERE type IN (${marks(types)}) AND at >= ?${siteFilter(keys)} GROUP BY d`)
    .all(...types, sinceIso, ...(keys ?? [])) as any[];
  return new Map(rows.map((r) => [r.d, r.n]));
}

/** Uptime checks per UTC day: how many ran, how many passed, average response time. */
export function dailyUptime(sinceIso: string, keys?: string[]): Map<string, { n: number; up: number; ms: number | null }> {
  const rows = getDb().prepare(`SELECT substr(at, 1, 10) AS d, COUNT(*) AS n, SUM(json_extract(data, '$.ok')) AS up, AVG(json_extract(data, '$.ms')) AS ms
    FROM events WHERE type = 'uptime_check' AND at >= ?${siteFilter(keys)} GROUP BY d`).all(sinceIso, ...(keys ?? [])) as any[];
  return new Map(rows.map((r) => [r.d, { n: r.n, up: r.up ?? 0, ms: r.ms }]));
}

/** Number of different sites with a backup recorded, per UTC day. */
export function backupDays(sinceIso: string, keys?: string[]): Map<string, number> {
  const rows = getDb().prepare(`SELECT substr(at, 1, 10) AS d, COUNT(DISTINCT site) AS n FROM events WHERE type = 'backup' AND at >= ?${siteFilter(keys)} GROUP BY d`)
    .all(sinceIso, ...(keys ?? [])) as any[];
  return new Map(rows.map((r) => [r.d, r.n]));
}

/** Events per site since a date for the given types. */
export function countsBySite(types: string[], sinceIso: string, keys?: string[]): Map<string, number> {
  const rows = getDb().prepare(`SELECT site, COUNT(*) AS n FROM events WHERE type IN (${marks(types)}) AND at >= ?${siteFilter(keys)} GROUP BY site`)
    .all(...types, sinceIso, ...(keys ?? [])) as any[];
  return new Map(rows.map((r) => [r.site, r.n]));
}

/** Keep the database small: drop uptime checks older than 90 days. */
export function prune() {
  const cutoff = new Date(Date.now() - 90 * 864e5).toISOString();
  getDb().prepare(`DELETE FROM events WHERE type = 'uptime_check' AND at < ?`).run(cutoff);
}
