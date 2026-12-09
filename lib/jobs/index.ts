import { loadSites } from '../config';
import { prune } from '../db';
import { runUptime } from './uptime';
import { runPressable } from './pressable';
import { runShopify } from './shopify';
import { runGa4 } from './ga4';

export const JOBS = {
  uptime: { everyMin: 5, run: runUptime },
  shopify: { everyMin: 15, run: runShopify },
  pressable: { everyMin: 60, run: runPressable },
  ga4: { everyMin: 360, run: runGa4 },
} as const;

export type JobName = keyof typeof JOBS;

export async function runJob(name: JobName) {
  const started = Date.now();
  try {
    const result = await JOBS[name].run(loadSites());
    if (name === 'uptime') prune();
    return { job: name, ok: true, ms: Date.now() - started, result };
  } catch (e: any) {
    return { job: name, ok: false, ms: Date.now() - started, error: e.message };
  }
}
