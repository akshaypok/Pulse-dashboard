import { since, dailyCounts } from './db';
import { lastDays, dailyPoints, dayLabel, REPORT_DAYS } from './report';

/** Names for the form plugins the Ting WordPress plugin listens to. */
export const FORM_PROVIDER: Record<string, string> = {
  'contact-form-7': 'Contact Form 7',
  'gravity-forms': 'Gravity Forms',
  wpforms: 'WPForms',
  elementor: 'Elementor Forms',
  'fluent-forms': 'Fluent Forms',
};

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const tally = (values: string[]) => {
  const m = new Map<string, number>();
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
};

/**
 * Form entries for one site over the report period, plus the period before it for comparison.
 * The plugin only sends the form plugin, form id and form title: never what visitors typed.
 */
export function formsReport(key: string) {
  const days = lastDays();
  const start = days[0];
  const prevStart = new Date(Date.parse(start) - REPORT_DAYS * 864e5).toISOString().slice(0, 10);
  const all = since(key, ['form_submission'], prevStart);
  const entries = all.filter((e) => e.at >= start);
  const day = new Date(Date.now() - 864e5).toISOString();
  const week = new Date(Date.now() - 7 * 864e5).toISOString();
  const daily = dailyPoints(days, dailyCounts(['form_submission'], start, [key]));
  const busiest = daily.reduce((b, d) => (d.value > b.value ? d : b), { label: '', value: 0 });

  // A form is the same form when plugin and id match, even if it was renamed.
  const formKey = (d: Record<string, any>) => `${d.provider ?? ''}:${d.form_id ?? d.form ?? ''}`;
  const names = new Map<string, string>();
  for (const e of entries) names.set(formKey(e.data), e.data.form || `Form ${e.data.form_id ?? ''}`.trim() || 'Unnamed form');
  const byForm = tally(entries.map((e) => formKey(e.data))).map((r) => ({ ...r, label: names.get(r.label) ?? r.label }));

  const weekday = (iso: string) => WEEKDAYS[(new Date(iso).getUTCDay() + 6) % 7];
  const byWeekday = WEEKDAYS.map((w) => ({ label: w, value: entries.filter((e) => weekday(e.at) === w).length }));

  return {
    count: entries.length,
    prevCount: all.length - entries.length,
    last24h: entries.filter((e) => e.at >= day).length,
    last7d: entries.filter((e) => e.at >= week).length,
    perDay: Math.round((entries.length / REPORT_DAYS) * 10) / 10,
    busiestDay: busiest.value ? busiest : null,
    lastAt: entries.at(-1)?.at ?? null,
    daily,
    byForm,
    byProvider: tally(entries.map((e) => FORM_PROVIDER[e.data.provider] ?? e.data.provider ?? 'Unknown')),
    byWeekday,
    recent: entries.slice(-8).reverse().map((e) => ({
      at: e.at,
      label: dayLabel(e.at.slice(0, 10)),
      form: e.data.form || 'Unnamed form',
      provider: FORM_PROVIDER[e.data.provider] ?? e.data.provider ?? '—',
    })),
  };
}
