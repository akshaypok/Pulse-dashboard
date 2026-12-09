// Shopify: new orders and revenue via the Admin GraphQL API (read_orders scope only).
// Token per store in SHOPIFY_TOKEN_<KEY>, e.g. SHOPIFY_TOKEN_MY_STORE.
import type { SiteConfig } from '../config';
import { addEvent, latest } from '../db';

const API_VERSION = process.env.SHOPIFY_API_VERSION || '2025-10';

const ORDERS = `query($q: String!, $after: String) {
  orders(first: 100, query: $q, after: $after, sortKey: CREATED_AT) {
    pageInfo { hasNextPage endCursor }
    nodes { name createdAt displayFinancialStatus totalPriceSet { shopMoney { amount currencyCode } } }
  }
}`;

export async function runShopify(sites: SiteConfig[]) {
  const shops = sites.filter((s) => s.enabled && s.platform === 'shopify' && s.shop);
  let newOrders = 0;
  for (const s of shops) {
    const token = process.env[`SHOPIFY_TOKEN_${s.key.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`];
    if (!token) { addEvent(s.key, 'shopify', 'job_error', { message: 'Admin API token not set' }); continue; }
    try {
      const since = latest(s.key, 'shopify_order')?.at ?? new Date(Date.now() - 864e5).toISOString();
      let after: string | null = null;
      do {
        const r: Response = await fetch(`https://${s.shop}/admin/api/${API_VERSION}/graphql.json`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
          body: JSON.stringify({ query: ORDERS, variables: { q: `created_at:>'${since}'`, after } }),
          cache: 'no-store',
        });
        const j: any = await r.json();
        if (!r.ok || j.errors) throw new Error(`${r.status} ${JSON.stringify(j.errors ?? '')}`);
        for (const o of j.data.orders.nodes) {
          if (o.createdAt <= since) continue;
          addEvent(s.key, 'shopify', 'shopify_order', {
            order: o.name, status: o.displayFinancialStatus,
            total: Number(o.totalPriceSet.shopMoney.amount), currency: o.totalPriceSet.shopMoney.currencyCode,
          }, new Date(o.createdAt).toISOString());
          newOrders++;
        }
        after = j.data.orders.pageInfo.hasNextPage ? j.data.orders.pageInfo.endCursor : null;
      } while (after);
    } catch (e: any) {
      addEvent(s.key, 'shopify', 'job_error', { message: e.message });
    }
  }
  return { shops: shops.length, new_orders: newOrders };
}
