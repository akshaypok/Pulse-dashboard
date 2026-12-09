import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

export type Platform = 'wordpress' | 'nextjs-headless' | 'shopify' | 'nextjs' | 'other';

export interface SiteConfig {
  key: string;              // short id, letters/digits/_/-
  name: string;
  platform: Platform;
  environment?: 'production' | 'staging' | 'sandbox';
  url?: string | null;      // main URL to check (for headless: the CMS)
  frontend_url?: string | null;  // Next.js frontend for headless sites
  health_url?: string | null;    // /api/ting-health on the frontend
  expect?: string;          // optional text the homepage must contain
  pressable_id?: number;
  shop?: string;            // xyz.myshopify.com
  ga4_property?: string;
  secret?: string;          // shared secret for the WordPress plugin
  enabled?: boolean;        // false = listed but not checked
}

/** All data lives outside the app, in the repo's top-level data/ folder (override with DATA_DIR). */
export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), '../../data');

export function loadSites(): SiteConfig[] {
  const file = path.join(DATA_DIR, 'sites.config.json');
  const raw = process.env.SITES_CONFIG || (existsSync(file) ? readFileSync(file, 'utf8') : ''); if (!raw.trim()) return []; const cfg = JSON.parse(raw) as { sites: SiteConfig[] };
  return cfg.sites.map((s) => ({
    ...s,
    enabled: s.enabled !== false,
    secret: s.secret || process.env[`TING_SECRET_${s.key.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`],
  }));
}
