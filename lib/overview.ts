import { loadSites, type SiteConfig } from './config';
import { latest, count, sumField, uptimePct } from './db';

export interface SiteSummary {
  key: string; name: string; platform: SiteConfig['platform']; environment: string; url: string | null;
  up: boolean | null; status: number | null; ms: number | null; ssl_days_left: number | null; checked_at: string | null;
  uptime_7d: number | null;
  php: string | null; wp: string | null; plugin_updates: number | null; core_update: string | null;
  edge_cache: string | null;
  forms_24h: number; orders_24h: number; revenue_24h: number;
  views_last_month: number | null; views_prior_month: number | null;
  views_this_month: number | null; visitors_last_month: number | null;
  last_backup: string | null;
  flags: string[];
}

const PHP_EOL_SOON = ['8.1', '8.2']; // 8.1 already out of support; 8.2 security support ends 31 Dec 2026

export function summarize(s: SiteConfig): SiteSummary {
  const now = Date.now();
  const day = new Date(now - 864e5).toISOString();
  const week = new Date(now - 7 * 864e5).toISOString();
  const up = latest(s.key, 'uptime_check');
  const health = latest(s.key, 'health');
  const hosting = latest(s.key, 'hosting');
  const traffic = latest(s.key, 'traffic');
  const backup = latest(s.key, 'backup');
  const plugins = latest(s.key, 'plugins');

  const php = health?.php_version?.split('.').slice(0, 2).join('.') ?? hosting?.php ?? null;
  const pluginUpdates = health?.plugin_updates?.length ?? plugins?.updates?.length ?? null;

  const flags: string[] = [];
  if (up && !up.ok) flags.push('Down');
  if (up?.ssl_days_left != null && up.ssl_days_left < 14) flags.push(`SSL ${up.ssl_days_left}d`);
  if (php && PHP_EOL_SOON.includes(php)) flags.push(`PHP ${php}`);
  if (pluginUpdates) flags.push(`${pluginUpdates} updates`);
  if (health?.core_update) flags.push(`WP ${health.core_update}`);
  if (hosting?.edge_cache && hosting.edge_cache !== 'enabled' && s.environment === 'production') flags.push('Cache off');
  if (s.pressable_id && s.environment === 'production' && (!backup || now - Date.parse(backup.at) > 26 * 3600e3)) flags.push('Backup late');

  return {
    key: s.key, name: s.name, platform: s.platform, environment: s.environment ?? 'production', url: s.frontend_url || s.url || null,
    up: up ? Boolean(up.ok) : null, status: up?.status ?? null, ms: up?.ms ?? null, ssl_days_left: up?.ssl_days_left ?? null,
    checked_at: up?.at ?? null,
    uptime_7d: uptimePct(s.key, week),
    php, wp: health?.wp_version ?? null, plugin_updates: pluginUpdates, core_update: health?.core_update ?? null,
    edge_cache: hosting?.edge_cache ?? null,
    forms_24h: count(s.key, 'form_submission', day),
    orders_24h: count(s.key, 'order_created', day) + count(s.key, 'shopify_order', day),
    revenue_24h: sumField(s.key, 'order_created', 'total', day) + sumField(s.key, 'shopify_order', 'total', day),
    views_last_month: traffic?.views_last_month ?? null, views_prior_month: traffic?.views_prior_month ?? null,
    views_this_month: traffic?.views_this_month ?? null, visitors_last_month: traffic?.visitors_last_month ?? null,
    last_backup: backup?.at ?? null,
    flags,
  };
}

export function overview(filter?: { platform?: string; environment?: string }) {
  return loadSites()
    .filter((s) => !filter?.platform || s.platform === filter.platform)
    .filter((s) => !filter?.environment || (s.environment ?? 'production') === filter.environment)
    .map(summarize);
}
