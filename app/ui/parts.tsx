import { Icon, type IconName } from './icons';
import type { DayState } from '@/lib/report';

/** Percentage change pill. Renders nothing when there is no earlier value to compare with. */
export function Delta({ now, before }: { now: number | null | undefined; before: number | null | undefined }) {
  if (now == null || !before) return null;
  const pct = Math.round(((now - before) / before) * 1000) / 10;
  return <span className={`delta ${pct > 0 ? 'up' : pct < 0 ? 'down' : ''}`}>{pct > 0 ? '↑ +' : pct < 0 ? '↓ ' : ''}{pct}%</span>;
}

const initials = (name: string) => name.replace(/^(https?:\/\/)?(www\.)?/, '').replace(/[^a-zA-Z0-9 ]/g, ' ').trim()
  .split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '·';

export interface Kpi { label: string; value: React.ReactNode; tone?: string; extra?: React.ReactNode }

/** Report header card: avatar, title, date pill, actions, then a row of headline figures. */
export function ReportHeader({ name, eyebrow, title, sub, period, actions, kpis = [], children }: {
  name: string; eyebrow: string; title: string; sub?: React.ReactNode; period: string; actions?: React.ReactNode; kpis?: Kpi[]; children?: React.ReactNode;
}) {
  return (
    <header className="card rhead" id="top">
      <div className="rhead-top">
        <span className="avatar" aria-hidden="true">{initials(name)}</span>
        <div className="rhead-title">
          <p className="eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
          {sub ? <div className="lede">{sub}</div> : null}
        </div>
        <div className="rhead-side">
          <span className="period"><Icon name="calendar" />{period}</span>
          {actions}
        </div>
      </div>
      {children}
      {kpis.length ? (
        <div className="kpis">
          {kpis.map((k) => (
            <div className="kpi" key={k.label}>
              <span className="lbl">{k.label}</span>
              <b className={k.tone}>{k.value}</b>
              {k.extra}
            </div>
          ))}
        </div>
      ) : null}
    </header>
  );
}

/** The summary card under the header. */
export function Summary({ id = 'summary', children }: { id?: string; children: React.ReactNode }) {
  return (
    <section className="summary" id={id}>
      <div className="summary-title"><Icon name="spark" /> Summary</div>
      <p>{children}</p>
    </section>
  );
}

/** Short written summary at the top of each section. */
export function Scout({ children }: { children: React.ReactNode }) {
  return (
    <div className="scout">
      <div className="scout-title"><Icon name="spark" /> Summary</div>
      <p>{children}</p>
    </div>
  );
}

export function Section({ id, title, icon, source, children }: { id: string; title: string; icon: IconName; source?: string; children: React.ReactNode }) {
  return (
    <section className="card section" id={id}>
      <header className="section-head">
        <h2><span className="chip"><Icon name={icon} /></span>{title}</h2>
        {source ? <span className="source">Source: <b>{source}</b></span> : null}
      </header>
      {children}
    </section>
  );
}

export function Tile({ label, value, icon, sub, tone, children }: {
  label: string; value: React.ReactNode; icon: IconName; sub?: React.ReactNode; tone?: string; children?: React.ReactNode;
}) {
  return (
    <div className="tile">
      <div className="tile-head"><span className="lbl">{label}</span><span className="chip"><Icon name={icon} /></span></div>
      <div className={`num ${tone ?? ''}`}>{value}</div>
      {children}
      {sub ? <div className="sub">{sub}</div> : null}
    </div>
  );
}

/** Ranked list: label and value on one line, a thin bar under it. */
export function BarList({ title, rows, empty, bars = true }: {
  title: string; rows: { label: string; value: number; display?: string }[]; empty?: string; bars?: boolean;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="barlist">
      <h3>{title}</h3>
      {rows.length ? rows.map((r) => (
        <div className="bar-row" key={r.label}>
          <span className="bar-label" title={r.label}>{r.label}</span><span className="bar-value">{r.display ?? r.value}</span>
          {bars ? <span className="bar-track"><span className="bar-fill" style={{ width: `${(r.value / max) * 100}%` }} /></span> : null}
        </div>
      )) : <p className="muted small">{empty ?? 'No data yet.'}</p>}
    </div>
  );
}

const STATE_LABEL: Record<DayState, string> = { ok: 'Healthy', partial: 'Partial', down: 'Mostly down', none: 'No data' };

/** One coloured cell per day, with the day of the month under each. */
export function DayStrip({ title, days, legend }: {
  title: string; days: { day: string; state: DayState; title: string }[]; legend?: Partial<Record<DayState, string>>;
}) {
  const names = { ...STATE_LABEL, ...legend };
  const used = (['ok', 'partial', 'down', 'none'] as DayState[]).filter((s) => legend?.[s] || days.some((d) => d.state === s));
  return (
    <div className="daystrip">
      <div className="strip-head">
        <h3>{title}</h3>
        <span className="legend">{used.map((s) => <span key={s}><i className={`key ${s}`} />{names[s]}</span>)}</span>
      </div>
      <div className="cells" style={{ '--n': days.length } as React.CSSProperties}>
        {days.map((d) => <span key={d.day} className={`cell ${d.state}`} title={d.title} />)}
        {days.map((d) => <span key={`l${d.day}`} className="cell-label">{Number(d.day.slice(8, 10))}</span>)}
      </div>
    </div>
  );
}

/** Closing card at the bottom of a report. */
export function Footer({ eyebrow, title, children, actions }: { eyebrow: string; title: string; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <section className="cta">
      <p className="eyebrow accent">{eyebrow}</p>
      <h2>{title}</h2>
      <p className="muted">{children}</p>
      {actions ? <div className="cta-actions">{actions}</div> : null}
    </section>
  );
}
