// Next.js calls register() once when the server starts. Set JOBS_ENABLED=true to run checks automatically.
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.JOBS_ENABLED === 'true') {
    const { startScheduler } = await import('./lib/scheduler');
    startScheduler();
  }
}
