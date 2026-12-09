import { JOBS, runJob, type JobName } from './jobs';

const g = globalThis as unknown as { __tingScheduler?: boolean };

/** Runs each job on its interval inside the Next.js server process. */
export function startScheduler() {
  if (g.__tingScheduler) return;
  g.__tingScheduler = true;
  for (const name of Object.keys(JOBS) as JobName[]) {
    const tick = async () => {
      const r = await runJob(name);
      console.log(`[ting-jobs] ${new Date().toISOString()} ${name}`, JSON.stringify(r.ok ? r.result : r.error));
    };
    setTimeout(tick, 5000); // first run shortly after start
    setInterval(tick, JOBS[name].everyMin * 60e3);
  }
  console.log('[ting-jobs] scheduler started');
}
