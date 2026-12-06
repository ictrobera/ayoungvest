import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { useFormat } from '@/shared/lib/useFormat';
import { Button } from '@/shared/ui/button';

// One metric over time (PP1.13-S04a; ADM-02; D-577): a single 2px line on one axis, a recessive
// grid, the part that can still change (today, provisional days) dashed. A crosshair snaps to the
// nearest period on hover and with the arrow keys; every value is also in the table view.

export type ChartPoint = {
  period: string;
  value: number;
  partial?: boolean;
  provisional?: boolean;
};

const HEIGHT = 220;
const M = { top: 12, right: 16, bottom: 28, left: 48 };
const TICKS = 4;

/** A clean step (1, 2 or 5 × 10ⁿ) so the axis reads 0, step, …, 4 × step. */
export function niceStep(max: number): number {
  if (max <= TICKS) return 1;
  const raw = max / TICKS;
  const pow = 10 ** Math.floor(Math.log10(raw));
  return ([1, 2, 5, 10].find((m) => m * pow >= raw) ?? 10) * pow;
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(280, Math.round(entry.contentRect.width)));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

export function LineChart({
  title,
  points,
  granularity,
  asTable: shownAsTable,
  onAsTableChange,
}: {
  title: string;
  points: ChartPoint[];
  granularity: 'day' | 'week';
  /** Held by the parent when given, so the choice survives a remount (new data arriving). */
  asTable?: boolean;
  onAsTableChange?: (asTable: boolean) => void;
}) {
  const { t } = useTranslation('admin');
  const { formatDate, formatNumber } = useFormat();
  const { ref, width } = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const [ownAsTable, setOwnAsTable] = useState(false);
  const asTable = shownAsTable ?? ownAsTable;
  const toggleTable = () => (onAsTableChange ?? setOwnAsTable)(!asTable);

  const day = (period: string) => formatDate(new Date(`${period}T00:00:00`));
  const when = (period: string) =>
    granularity === 'week' ? t('metrics.chart.weekOfDate', { date: day(period) }) : day(period);
  const note = (p: ChartPoint) =>
    p.partial ? t('metrics.partial') : p.provisional ? t('metrics.provisionalShort') : '';

  const n = points.length;
  const max = Math.max(0, ...points.map((p) => p.value));
  const step = niceStep(max);
  const top = step * TICKS;
  const plotW = width - M.left - M.right;
  const plotH = HEIGHT - M.top - M.bottom;
  const x = (i: number) => M.left + (n <= 1 ? plotW / 2 : (i * plotW) / (n - 1));
  const y = (v: number) => M.top + plotH - (v / top) * plotH;
  const firstChanging = points.findIndex((p) => p.partial || p.provisional);
  const settled = firstChanging === -1 ? n : firstChanging;
  const path = (from: number, to: number) =>
    points
      .slice(from, to)
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(from + i)},${y(p.value)}`)
      .join('');

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) * width) / (rect.width || width);
    const i = n <= 1 ? 0 : Math.round(((px - M.left) / plotW) * (n - 1));
    setActive(Math.min(n - 1, Math.max(0, i)));
  };
  const keys = (e: KeyboardEvent<SVGSVGElement>) => {
    const moves: Record<string, (i: number) => number> = {
      ArrowLeft: (i) => i - 1,
      ArrowRight: (i) => i + 1,
      Home: () => 0,
      End: () => n - 1,
    };
    const move = moves[e.key];
    if (!move || n === 0) return;
    e.preventDefault();
    setActive((i) => Math.min(n - 1, Math.max(0, move(i ?? n - 1))));
  };
  const current = active === null ? null : points[active];
  const readout = current
    ? [formatNumber(current.value), when(current.period), note(current)].filter(Boolean).join(', ')
    : '';
  const summary =
    n > 0
      ? t('metrics.chart.summary', {
          metric: title,
          from: when(points[0]!.period),
          to: when(points[n - 1]!.period),
          max: formatNumber(max),
        })
      : title;

  return (
    <figure className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <figcaption className="text-lg font-semibold">{title}</figcaption>
        <Button variant="outline" size="sm" onClick={toggleTable}>
          {asTable ? t('metrics.chart.showChart') : t('metrics.chart.showTable')}
        </Button>
      </div>
      {asTable ? (
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <caption className="sr-only">{summary}</caption>
            <thead>
              <tr className="border-b text-left">
                <th scope="col" className="px-3 py-2 font-medium">
                  {granularity === 'week' ? t('metrics.chart.weekOf') : t('metrics.chart.date')}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {t('metrics.chart.count')}
                </th>
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.period} className="border-b last:border-0">
                  <td className="px-3 py-2">
                    {day(p.period)}
                    {note(p) && (
                      <span className="block text-xs text-muted-foreground">{note(p)}</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatNumber(p.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={ref} className="relative">
          <svg
            role="img"
            aria-label={summary}
            tabIndex={0}
            width={width}
            height={HEIGHT}
            className="block max-w-full touch-none rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            onPointerMove={pick}
            onPointerDown={pick}
            onPointerLeave={() => setActive(null)}
            onKeyDown={keys}
            onBlur={() => setActive(null)}
          >
            {Array.from({ length: TICKS + 1 }, (_, i) => i * step).map((v) => (
              <g key={v}>
                <line
                  x1={M.left}
                  x2={width - M.right}
                  y1={y(v)}
                  y2={y(v)}
                  className="stroke-border/40"
                  strokeWidth={1}
                />
                <text
                  x={M.left - 8}
                  y={y(v)}
                  dy="0.32em"
                  textAnchor="end"
                  className="fill-muted-foreground text-xs"
                >
                  {formatNumber(v)}
                </text>
              </g>
            ))}
            {n > 0 &&
              [0, n - 1]
                .filter((i, k, all) => all.indexOf(i) === k)
                .map((i) => (
                  <text
                    key={i}
                    x={x(i)}
                    y={HEIGHT - 8}
                    textAnchor={n === 1 ? 'middle' : i === 0 ? 'start' : 'end'}
                    className="fill-muted-foreground text-xs"
                  >
                    {day(points[i]!.period)}
                  </text>
                ))}
            <path
              d={path(0, settled)}
              fill="none"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              className="stroke-primary"
            />
            {settled < n && (
              <path
                data-testid="changing"
                d={path(Math.max(0, settled - 1), n)}
                fill="none"
                strokeWidth={2}
                strokeDasharray="4 4"
                strokeLinecap="round"
                className="stroke-primary"
              />
            )}
            {current && active !== null && (
              <g aria-hidden>
                <line
                  x1={x(active)}
                  x2={x(active)}
                  y1={M.top}
                  y2={M.top + plotH}
                  className="stroke-muted-foreground"
                  strokeWidth={1}
                />
                <circle
                  cx={x(active)}
                  cy={y(current.value)}
                  r={4}
                  strokeWidth={2}
                  className="fill-primary stroke-card"
                />
              </g>
            )}
          </svg>
          {current && active !== null && (
            <div
              aria-hidden
              className="pointer-events-none absolute top-0 rounded-md border bg-popover px-2 py-1 text-xs whitespace-nowrap shadow-sm"
              style={{
                left: Math.min(Math.max(x(active), 60), width - 60),
                transform: 'translateX(-50%)',
              }}
            >
              <strong className="block text-sm tabular-nums">{formatNumber(current.value)}</strong>
              <span className="block text-muted-foreground">{when(current.period)}</span>
              {note(current) && (
                <span className="block text-muted-foreground">{note(current)}</span>
              )}
            </div>
          )}
          <p className="sr-only" aria-live="polite">
            {readout}
          </p>
        </div>
      )}
      {firstChanging !== -1 && !asTable && (
        <p className="text-sm text-muted-foreground">{t('metrics.stillChanging')}</p>
      )}
      {points.some((p) => p.provisional) && (
        <p className="text-sm text-muted-foreground">{t('metrics.provisional')}</p>
      )}
    </figure>
  );
}
