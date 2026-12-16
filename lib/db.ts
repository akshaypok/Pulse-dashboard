import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config';

export interface EventRow { site: string; source: string; type: string; at: string; data: Record<string, any> }
type Stored = EventRow & { id: number };

/** Events live in one JSON file (data/events.json, override with TING_EVENTS). Loaded on first use, never at build time. */
export const EVENTS_FILE = process.env.TING_EVENTS || path.join(DATA_DIR, 'events.json');

const g = globalThis as unknown as { __tingEvents?: { rows: Stored[]; nextId: number; timer?: NodeJS.Timeout } };

function store() {
  if (g.__tingEvents) return g.__tingEvents;
  let rows: Stored[] = [];
  try { if (existsSync(EVENTS_FILE)) rows = JSON.parse(readFileSync(EVENTS_FILE, 'utf8')); } catch { rows = []; }
  return (g.__tingEvents = { rows, nextId: rows.reduce((m, r) => Math.max(m, r.id), 0) + 1 });
}

function save() {
  const st = store();
  if (st.timer) return;
  st.timer = setTimeout(() => {
    st.timer = undefined;
    try {
      mkdirSync(path.dirname(EVENTS_FILE), { recursive: true });
      const tmp = EVENTS_FILE + '.tmp';
      writeFileSync(tmp, JSON.stringify(st.rows));
      renameSync(tmp, EVENTS_FILE);
    } catch (e) { console.error('Could not write events file:', (e as Error).message); }
  }, 500);
}

const rows = () => store().rows;
const ok = (v: any) => (v && typeof v === 'object' ? v : {});
const byNewest = (a: Stored, b: Stored) => (a.at < b.at ? 1 : a.at > b.at ? -1 : b.id - a.id);
const day = (r: Stored) => r.at.slice(0, 10);

export function addEvent(site: string, source: string, type: string, data: object, at = new Date().toISOString()) {
  const st = store();
  st.rows.push({ id: st.nextId++, site, source, type, at, data: data as Record<string, any> });
  save();
}

export function latest(site: string, type: string): (Record<string, any> & { at: string }) | null {
  let best: Stored | null = null;
  for (const r of rows()) if (r.site === site && r.type === type && (!best || byNewest(r, best) < 0)) best = r;
  return best ? { at: best.at, ...best.data } : null;
}

export function count(site: string, type: string, sinceIso: string): number {
  return rows().filter((r) => r.site === site && r.type === type && r.at >= sinceIso).length;
}

export function sumField(site: string, type: string, field: string, sinceIso: string): number {
  let s = 0;
  for (const r of rows()) if (r.site === site && r.type === type && r.at >= sinceIso) s += Number(ok(r.data)[field]) || 0;
  return s;
}

export function uptimePct(site: string, sinceIso: string): number | null {
  const rs = rows().filter((r) => r.site === site && r.type === 'uptime_check' && r.at >= sinceIso);
  const up = rs.filter((r) => Number(r.data.ok)).length;
  return rs.length ? Math.round((up / rs.length) * 10000) / 100 : null;
}

export function recent(site: string | null, limit = 50): EventRow[] {
  return rows().filter((r) => !site || r.site === site).sort(byNewest).slice(0, limit).map(({ id, ...e }) => e);
}

/** All events of the given types for one site since a date, oldest first. */
export function since(site: string, types: string[], sinceIso: string): EventRow[] {
  return rows().filter((r) => r.site === site && types.includes(r.type) && r.at >= sinceIso)
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id - b.id)).map(({ id, ...e }) => e);
}

const pick = (types: string[], sinceIso: string, keys?: string[]) =>
  rows().filter((r) => types.includes(r.type) && r.at >= sinceIso && (!keys || keys.includes(r.site)));

/** Events per UTC day ("YYYY-MM-DD" → count) for the given types, optionally limited to some sites. */
export function dailyCounts(types: string[], sinceIso: string, keys?: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of pick(types, sinceIso, keys)) m.set(day(r), (m.get(day(r)) ?? 0) + 1);
  return m;
}

/** Uptime checks per UTC day: how many ran, how many passed, average response time. */
export function dailyUptime(sinceIso: string, keys?: string[]): Map<string, { n: number; up: number; ms: number | null }> {
  const acc = new Map<string, { n: number; up: number; msSum: number; msN: number }>();
  for (const r of pick(['uptime_check'], sinceIso, keys)) {
    const a = acc.get(day(r)) ?? { n: 0, up: 0, msSum: 0, msN: 0 };
    a.n++; a.up += Number(r.data.ok) ? 1 : 0;
    if (typeof r.data.ms === 'number') { a.msSum += r.data.ms; a.msN++; }
    acc.set(day(r), a);
  }
  return new Map([...acc].map(([d, a]) => [d, { n: a.n, up: a.up, ms: a.msN ? a.msSum / a.msN : null }]));
}

/** Number of different sites with a backup recorded, per UTC day. */
export function backupDays(sinceIso: string, keys?: string[]): Map<string, number> {
  const sets = new Map<string, Set<string>>();
  for (const r of pick(['backup'], sinceIso, keys)) (sets.get(day(r)) ?? sets.set(day(r), new Set()).get(day(r))!).add(r.site);
  return new Map([...sets].map(([d, s]) => [d, s.size]));
}

/** Events per site since a date for the given types. */
export function countsBySite(types: string[], sinceIso: string, keys?: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of pick(types, sinceIso, keys)) m.set(r.site, (m.get(r.site) ?? 0) + 1);
  return m;
}

/** Keep the file small: drop uptime checks older than 90 days. */
export function prune() {
  const cutoff = new Date(Date.now() - 90 * 864e5).toISOString();
  const st = store();
  const before = st.rows.length;
  st.rows = st.rows.filter((r) => !(r.type === 'uptime_check' && r.at < cutoff));
  if (st.rows.length !== before) save();
}
