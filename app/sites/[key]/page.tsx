import { notFound } from 'next/navigation';
import { loadSites } from '@/lib/config';
import { lastDays, periodLabel, REPORT_DAYS } from '@/lib/report';
import { formsReport } from '@/lib/forms';
import { num, ago, PLATFORM_LABEL } from '@/lib/format';
import { Shell } from '../../ui/shell';
import type { TocItem } from '../../ui/toc';
import { ReportHeader, Summary, Section, Scout, Tile, BarList, Delta } from '../../ui/parts';
import { Chart } from '../../ui/chart';

export const dynamic = 'force-dynamic';

// Sections are added back one at a time. Each one gets a TOC entry here and a <Section> below.
const TOC: TocItem[] = [
  { href: '#summary', label: 'Summary', icon: 'spark' },
  { href: '#forms', label: 'Form submissions', icon: 'form' },
];

const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
const entries = (n: number) => plural(n, 'form entry', 'form entries');

export default async function SitePage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const site = loadSites().find((s) => s.key === decodeURIComponent(key));
  if (!site) notFound();
  const f = formsReport(site.key);
  const top = f.byForm[0];

  return (
    <Shell toc={TOC} site={site.key}>
      <ReportHeader
        name={site.name}
        eyebrow={`Site report · last ${REPORT_DAYS} days`}
        title={site.name}
        period={`${periodLabel(lastDays())} · ${REPORT_DAYS} days`}
        sub={<>
          {PLATFORM_LABEL[site.platform]} · {site.environment ?? 'production'}
          {site.url ? <> · <a href={site.url} target="_blank" rel="noreferrer">{site.url}</a></> : null}
        </>}
        kpis={[
          { label: 'Form entries', value: num(f.count), extra: <Delta now={f.count} before={f.prevCount} /> },
          { label: 'Last 7 days', value: num(f.last7d) },
          { label: 'Last 24 hours', value: num(f.last24h) },
          { label: 'Active forms', value: num(f.byForm.length) },
        ]}
      />

      <Summary>
        {f.count
          ? `${site.name} received ${entries(f.count)} in the last ${REPORT_DAYS} days${f.prevCount ? `, against ${num(f.prevCount)} in the ${REPORT_DAYS} days before` : ''}.`
          : `${site.name} has had no form entries in the last ${REPORT_DAYS} days.`}
        {' '}More sections are on the way: Development activity, CMS &amp; plugin health and Backups.
      </Summary>

      <Section id="forms" title="Form submissions" icon="form" source="Ting WordPress plugin">
        <Scout>
          {f.count
            ? <>{entries(f.count)} came in across {plural(f.byForm.length, 'form')}, about {f.perDay} a day. “{top.label}” was the busiest with {num(top.value)}.
              {f.busiestDay ? ` The busiest day was ${f.busiestDay.label} with ${num(f.busiestDay.value)}.` : ''} The last entry arrived {ago(f.lastAt)}.</>
            : site.secret
              ? <>No form entries yet. They appear here once the Ting WordPress plugin is active on this site and a visitor submits a form (Contact Form 7, Gravity Forms, WPForms, Elementor or Fluent Forms).</>
              : <>No form entries yet, and this site has no plugin secret. Run <code>npm run setup</code> and install the Ting WordPress plugin.</>}
          {' '}Only counts and form names are sent, never what visitors typed.
        </Scout>

        <div className="tiles">
          <Tile label="Submissions" icon="form" value={num(f.count)} sub={`last ${REPORT_DAYS} days`}><Delta now={f.count} before={f.prevCount} /></Tile>
          <Tile label="Previous period" icon="calendar" value={num(f.prevCount)} sub={`the ${REPORT_DAYS} days before`} />
          <Tile label="Avg per day" icon="trend" value={f.perDay} />
          <Tile label="Last 24 hours" icon="clock" value={num(f.last24h)} sub={f.lastAt ? `last entry ${ago(f.lastAt)}` : undefined} />
        </div>

        {f.count ? (
          <>
            <Chart title="Submissions per day" kind="columns" points={f.daily} />
            <div className="lists">
              <BarList title="Form performance" rows={f.byForm} />
              <BarList title="Form plugin" rows={f.byProvider} />
              <BarList title="By day of week" rows={f.byWeekday} />
              <div className="barlist">
                <h3>Latest entries</h3>
                {f.recent.map((e, i) => (
                  <div className="bar-row" key={i} title={e.at}>
                    <span className="bar-label" title={`${e.form} · ${e.provider}`}>{e.form}</span>
                    <span className="bar-value muted">{ago(e.at)}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : null}
      </Section>
    </Shell>
  );
}
