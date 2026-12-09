// Day-by-day figures for the report pages, built only from events already stored.
import { latest, since, dailyCounts, dailyUptime } from './db';

export const REPORT_DAYS = 30;

/** The last n UTC days as "YYYY-MM-DD", oldest first. */
export function lastDays(n = REPORT_DAYS) {
  const now = Date.now();
  return Array.from({ length: n }, (_, i) => new Date(now - (n - 1 - i) * 864e5).toISOString().slice(0, 10));
}

export const dayLabel = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const periodLabel = (days: string[]) => `${dayLabel(days[0])} – ${dayLabel(days[days.length - 1])}`;

export type DayState = 'ok' | 'partial' | 'down' | 'none';

/** One entry per day: share of uptime checks that passed and average response time. */
export function uptimeDays(days: string[], keys?: string[]) {
  const m = dailyUptime(days[0], keys);
  return days.map((d) => {
    const r = m.get(d);
    const pct = r?.n ? (r.up / r.n) * 100 : null;
    const state: DayState = pct == null ? 'none' : pct === 100 ? 'ok' : pct >= 95 ? 'partial' : 'down';
    return { day: d, label: dayLabel(d), state, pct, n: r?.n ?? 0, up: r?.up ?? 0, ms: r?.ms == null ? null : Math.round(r.ms) };
  });
}

export function dailyPoints(days: string[], counts: Map<string, number>) {
  return days.map((d) => ({ label: dayLabel(d), value: counts.get(d) ?? 0 }));
}

export function siteReport(key: string) {
  const days = lastDays();
  const start = days[0];
  const uptime = uptimeDays(days, [key]);
  const checks = since(key, ['uptime_check'], start);
  const orders = since(key, ['order_created', 'shopify_order'], start);
  const forms = since(key, ['form_submission'], start);
  const backups = since(key, ['backup'], start);

  const tally = (values: string[]) => {
    const m = new Map<string, number>();
    for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
    return [...m].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  };

  // Never add different currencies together.
  const revenue = new Map<string, number>();
  for (const o of orders) revenue.set(o.data.currency ?? '', (revenue.get(o.data.currency ?? '') ?? 0) + (Number(o.data.total) || 0));

  const total = uptime.reduce((t, d) => t + d.n, 0);
  const passed = uptime.reduce((t, d) => t + d.up, 0);
  const times = checks.map((c) => Number(c.data.ms)).filter(Number.isFinite);
  const daysWithChecks = uptime.filter((d) => d.ms != null);
  const health = latest(key, 'health');
  const plugins = latest(key, 'plugins');
  const day = new Date(Date.now() - 864e5).toISOString();

  return {
    days,
    period: periodLabel(days),
    uptime: {
      days: uptime,
      checks: total,
      failed: total - passed,
      pct: total ? Math.round((passed / total) * 10000) / 100 : null,
      avgMs: times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : null,
      // With under three days of checks, plot every check; after that, one average per day.
      response: daysWithChecks.length >= 3
        ? { title: 'Average response time per day', points: daysWithChecks.map((d) => ({ label: d.label, value: d.ms! })) }
        : { title: 'Response time per check', points: checks.slice(-120).map((c) => ({
          label: new Date(c.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC',
          value: Number(c.data.ms) || 0,
        })) },
      recent: checks.slice(-60),
    },
    orders: {
      count: orders.length,
      last24h: orders.filter((o) => o.at >= day).length,
      revenue: [...revenue].map(([currency, sum]) => ({ currency, total: Math.round(sum * 100) / 100 })),
      daily: dailyPoints(days, dailyCounts(['order_created', 'shopify_order'], start, [key])),
    },
    forms: {
      count: forms.length,
      last24h: forms.filter((f) => f.at >= day).length,
      daily: dailyPoints(days, dailyCounts(['form_submission'], start, [key])),
      byForm: tally(forms.map((f) => f.data.form || 'Unnamed form')),
      byProvider: tally(forms.map((f) => f.data.provider || 'unknown')),
    },
    backups: days.map((d) => ({ day: d, label: dayLabel(d), recorded: backups.some((b) => b.at.startsWith(d)) })),
    restorePoints: (latest(key, 'backup')?.points ?? null) as number | null,
    ga4: latest(key, 'ga4_traffic'),
    pluginUpdates: (health?.plugin_updates ?? plugins?.updates ?? null) as { name?: string; current?: string; new?: string }[] | null,
    pluginsTotal: (health?.plugins_total ?? plugins?.total ?? null) as number | null,
    pluginsActive: (health?.plugins_active ?? null) as number | null,
    themeUpdates: (health?.theme_updates ?? null) as number | null,
  };
}
