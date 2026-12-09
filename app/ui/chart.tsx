'use client';
import { useId, useState } from 'react';

export interface Point { label: string; value: number }

const W = 1000;
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

/** Round the top of the scale up to 1, 2, 2.5 or 5 × a power of ten. */
function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}

/** Single-series chart with axes, a hover read-out and a table view. */
export function Chart({ title, points, unit = '', kind = 'area', height = 200 }: {
  title: string; points: Point[]; unit?: string; kind?: 'area' | 'columns'; height?: number;
}) {
  const gid = `g${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [hover, setHover] = useState<number | null>(null);
  const H = height;
  const n = points.length;
  const max = niceMax(Math.max(0, ...points.map((p) => p.value)));
  const fx = (i: number) => (kind === 'columns' ? (i + 0.5) / n : n > 1 ? i / (n - 1) : 0.5); // 0..1 across
  const y = (v: number) => H - (v / max) * (H - 4);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${fx(i) * W},${y(p.value)}`).join('');
  const fmt = (v: number) => `${new Intl.NumberFormat('en-IN').format(v)}${unit}`;
  const step = Math.max(1, Math.ceil(n / 7));
  const xTicks = points.map((_, i) => i).filter((i) => i === n - 1 || (i % step === 0 && n - 1 - i >= step / 2));
  const at = hover == null ? null : points[hover];
  const colW = Math.min(48, Math.max(2, (W / Math.max(1, n)) * 0.62));

  return (
    <figure className="chart">
      <figcaption>
        <h3>{title}</h3>
        <span className="readout" aria-live="polite">{at ? `${at.label}: ${fmt(at.value)}` : `Peak ${fmt(Math.max(0, ...points.map((p) => p.value)))}`}</span>
      </figcaption>
      <div className="chart-body">
        <div className="yaxis" style={{ height: H }} aria-hidden="true">
          {[1, 0.75, 0.5, 0.25, 0].map((t) => <span key={t} style={{ top: `${(1 - t) * 100}%` }}>{compact.format(max * t)}</span>)}
        </div>
        <div className="plot" style={{ height: H }}
          onPointerMove={(e) => {
            if (!n) return;
            const r = e.currentTarget.getBoundingClientRect();
            const f = (e.clientX - r.left) / r.width;
            setHover(Math.min(n - 1, Math.max(0, kind === 'columns' ? Math.floor(f * n) : Math.round(f * (n - 1)))));
          }}
          onPointerLeave={() => setHover(null)}>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" role="img" aria-label={title}>
            <defs>
              <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" style={{ stopColor: 'var(--accent)', stopOpacity: 0.32 }} />
                <stop offset="1" style={{ stopColor: 'var(--accent)', stopOpacity: 0.02 }} />
              </linearGradient>
            </defs>
            {[0.25, 0.5, 0.75].map((t) => <line key={t} className="gridline" x1="0" x2={W} y1={H * t} y2={H * t} />)}
            {kind === 'columns'
              ? points.map((p, i) => <rect key={i} className={`column ${hover === i ? 'on' : ''}`} x={fx(i) * W - colW / 2} y={y(p.value)} width={colW} height={H - y(p.value)} rx="3" />)
              : n ? <>
                {n > 1 ? <path d={`${line}L${W},${H}L0,${H}Z`} fill={`url(#${gid})`} /> : null}
                <path className="line" d={n > 1 ? line : `M0,${y(points[0].value)}L${W},${y(points[0].value)}`} />
              </> : null}
            {hover != null ? <line className="crosshair" x1={fx(hover) * W} x2={fx(hover) * W} y1="0" y2={H} /> : null}
          </svg>
        </div>
        <span />
        <div className="xaxis" aria-hidden="true">
          {xTicks.map((i) => <span key={i} style={{ left: `${fx(i) * 100}%` }}>{points[i].label}</span>)}
        </div>
      </div>
      <details>
        <summary>Show as table</summary>
        <div className="tablewrap scroll"><table><tbody>{points.map((p, i) => <tr key={i}><td>{p.label}</td><td className="n">{fmt(p.value)}</td></tr>)}</tbody></table></div>
      </details>
    </figure>
  );
}
