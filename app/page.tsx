import { redirect } from 'next/navigation';
import { loadSites } from '@/lib/config';

export const dynamic = 'force-dynamic';

/** The home page opens the first site's report; the sidebar switches between sites. */
export default function Home() {
  const site = loadSites()[0];
  if (!site) return <main className="report-main"><div className="card empty">No sites yet. Add one to <code>data/sites.config.json</code>.</div></main>;
  redirect(`/sites/${encodeURIComponent(site.key)}`);
}
