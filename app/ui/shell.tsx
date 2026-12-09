import Link from 'next/link';
import { loadSites } from '@/lib/config';
import { Toc, type TocItem } from './toc';

/** Page frame: brand, "On this page" and a site switcher on the left, report on the right. */
export function Shell({ toc, current, tocTitle = 'On this page', site, children }: {
  toc: TocItem[]; current?: string; tocTitle?: string; site?: string; children: React.ReactNode;
}) {
  const sites: TocItem[] = loadSites().map((s) => ({ href: `/sites/${encodeURIComponent(s.key)}`, label: s.name, icon: 'globe' }));
  return (
    <div className="report">
      <aside className="toc-wrap">
        <div className="toc">
          <Link href="/" className="brand"><span className="logo">T</span>Ting Site Ops</Link>
          <h4>{tocTitle}</h4>
          <Toc items={toc} current={current} />
          {sites.length > 1 ? (
            <>
              <h4>Sites</h4>
              <Toc items={sites} current={site ? `/sites/${encodeURIComponent(site)}` : undefined} label="Sites" />
            </>
          ) : null}
        </div>
      </aside>
      <div className="report-main">{children}</div>
    </div>
  );
}
