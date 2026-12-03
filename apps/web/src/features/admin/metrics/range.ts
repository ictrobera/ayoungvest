// The Metrics page's view (PP1.13-S04a; D-559 A-8, D-577): a preset range or custom dates, day or
// week, and the selected metric, all kept in the URL. The API counts in the reporting time zone and
// stops at its today, so presets use the browser's date.

export const PRESETS = { '7d': 7, '30d': 30, '90d': 90, '12m': 365 } as const;
export type Preset = keyof typeof PRESETS;
export type Granularity = 'day' | 'week';
/** The API's limit (S02b). */
export const MAX_DAYS = 400;
export const DEFAULT_METRIC = 'signups';

export type MetricsView = {
  range: Preset | 'custom';
  from: string;
  to: string;
  granularity: Granularity;
  metric: string;
  /** The breakdown asked for; shown only when the selected metric allows it (S04b). */
  breakdown: Breakdown;
};

export type Breakdown = 'none' | 'sector' | 'country' | 'action' | 'type';
const BREAKDOWNS: readonly Breakdown[] = ['none', 'sector', 'country', 'action', 'type'];

/** The breakdowns each metric allows, as in the API's metric definitions (S01b). */
export const METRIC_BREAKDOWNS: Readonly<Record<string, readonly Exclude<Breakdown, 'none'>[]>> = {
  signups: ['sector', 'country'],
  activated_users: ['sector', 'country', 'action'],
  projects_published: ['sector', 'country'],
  moderation_actions: ['type'],
  account_deletions: ['type'],
  data_requests_created: ['type'],
  data_requests_closed: ['type'],
};

/** The view's breakdown when its metric allows it, otherwise none. */
export const breakdownOf = (view: Pick<MetricsView, 'metric' | 'breakdown'>): Breakdown =>
  view.breakdown !== 'none' && METRIC_BREAKDOWNS[view.metric]?.includes(view.breakdown)
    ? view.breakdown
    : 'none';

const DAY_MS = 86_400_000;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The local calendar day of a date, as YYYY-MM-DD. */
export function isoDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

/** Days from `from` to `to`, both included. */
export const daysIn = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1;

export function presetRange(preset: Preset, today: Date): { from: string; to: string } {
  const to = isoDay(today);
  return { from: addDays(to, 1 - PRESETS[preset]), to };
}

/** Custom dates are valid when both are days, in order, and at most 400 days apart. */
export const validCustom = (from: string, to: string) =>
  ISO_DAY.test(from) && ISO_DAY.test(to) && from <= to && daysIn(from, to) <= MAX_DAYS;

/** The view in the URL; anything missing or invalid falls back to the last 30 days by day. */
export function readView(params: URLSearchParams, today: Date): MetricsView {
  const granularity: Granularity = params.get('by') === 'week' ? 'week' : 'day';
  const metric = params.get('metric') ?? DEFAULT_METRIC;
  const asked = params.get('breakdown') as Breakdown | null;
  const breakdown: Breakdown = asked && BREAKDOWNS.includes(asked) ? asked : 'none';
  const range = params.get('range');
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  if (range === 'custom' && validCustom(from, to)) {
    return { range, from, to, granularity, metric, breakdown };
  }
  const preset: Preset = range && range in PRESETS ? (range as Preset) : '30d';
  return { range: preset, ...presetRange(preset, today), granularity, metric, breakdown };
}

/** The URL parameters for a view (custom dates only when the range is custom). */
export function writeView(view: MetricsView): URLSearchParams {
  const params = new URLSearchParams({ range: view.range, by: view.granularity });
  if (view.range === 'custom') {
    params.set('from', view.from);
    params.set('to', view.to);
  }
  if (view.metric !== DEFAULT_METRIC) params.set('metric', view.metric);
  if (view.breakdown !== 'none') params.set('breakdown', view.breakdown);
  return params;
}
