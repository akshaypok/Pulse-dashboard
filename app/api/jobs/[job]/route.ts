// Run one job now: POST /api/jobs/uptime  (Authorization: Bearer TING_API_TOKEN)
// Useful from an OS cron job if you don't want the built-in scheduler.
import { JOBS, runJob, type JobName } from '@/lib/jobs';
import { authorized } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request, ctx: { params: Promise<{ job: string }> }) {
  if (!authorized(req)) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const { job } = await ctx.params;
  if (!(job in JOBS)) return Response.json({ error: `unknown job; use one of ${Object.keys(JOBS).join(', ')}` }, { status: 404 });
  return Response.json(await runJob(job as JobName));
}
