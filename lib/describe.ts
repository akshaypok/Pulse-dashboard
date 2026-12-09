import { num } from './format';

export const EVENT_LABEL: Record<string, string> = {
  form_submission: 'Form entry', order_created: 'New order', order_status: 'Order status', shopify_order: 'Shopify order',
  update_applied: 'Update applied', health: 'Health report', job_error: 'Job error', hosting: 'Hosting', traffic: 'Traffic', backup: 'Backup',
  plugins: 'Plugins', ga4_traffic: 'GA4 traffic', uptime_check: 'Uptime check',
};

/** One plain-English line for an event, in place of raw JSON. */
export function describe(type: string, d: Record<string, any>): string {
  const join = (...parts: unknown[]) => parts.filter(Boolean).join(' · ');
  const money = d.total == null ? '' : `${d.currency ?? ''} ${num(d.total)}`.trim();
  switch (type) {
    case 'form_submission': return join(d.form || 'Unnamed form', d.provider);
    case 'order_created': return join(d.order_id && `Order #${d.order_id}`, money, d.status);
    case 'shopify_order': return join(d.order && `Order ${d.order}`, money, d.status);
    case 'order_status': return join(`Order #${d.order_id}`, `${d.from} → ${d.to}`);
    case 'update_applied': return join(d.type, d.action, Array.isArray(d.items) && d.items.join(', '));
    case 'health': return join(d.wp_version && `WordPress ${d.wp_version}`, d.php_version && `PHP ${d.php_version}`, d.plugin_updates && `${d.plugin_updates.length} plugin updates`);
    case 'hosting': return join(d.state, d.php && `PHP ${d.php}`, d.edge_cache && `edge cache ${d.edge_cache}`);
    case 'traffic': return join(d.views_last_month != null && `${num(d.views_last_month)} views last month`, d.views_this_month != null && `${num(d.views_this_month)} this month`);
    case 'ga4_traffic': return join(`${num(d.users_7d)} users`, `${num(d.views_7d)} views in 7 days`);
    case 'backup': return d.points ? `${d.points} restore points` : 'Backup recorded';
    case 'plugins': return join(`${d.total} plugins`, `${d.updates?.length ?? 0} updates waiting`);
    case 'job_error': return d.message ?? 'Unknown error';
    default: return JSON.stringify(d);
  }
}
