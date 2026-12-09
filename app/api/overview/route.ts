// JSON of every site's current state, for scripts or another dashboard. Needs TING_API_TOKEN.
import { overview } from '@/lib/overview';
import { authorized } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (!authorized(req)) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const url = new URL(req.url);
  const sites = overview({
    platform: url.searchParams.get('platform') ?? undefined,
    environment: url.searchParams.get('environment') ?? undefined,
  });
  return Response.json({ generated_at: new Date().toISOString(), sites });
}
