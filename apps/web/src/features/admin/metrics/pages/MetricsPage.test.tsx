import type { AdminMetricsResponse, MetricSeries } from '@ayoungvest/shared';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../../../test/render-app';
import { sessionFor } from '../../../../test/session';

import { MetricsPage } from './MetricsPage';

// Admin → Metrics (PP1.13-S04a; ADM-02; D-577): a tile per metric with its total, the selected
// metric's chart, the zone line, the CSV link, presets and the weeks-only switch.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const metric = (key: string, total: number): MetricSeries => ({
  key,
  total,
  series: [
    { period: '2026-12-01', value: total - 1 },
    { period: '2026-12-02', value: 1, partial: true },
  ],
});
const response = (over: Partial<AdminMetricsResponse> = {}): AdminMetricsResponse => ({
  from: '2026-11-03',
  to: '2026-12-02',
  granularity: 'day',
  breakdown: 'none',
  reportingTz: 'Africa/Addis_Ababa',
  utcOffset: 'UTC+3',
  metrics: [metric('signups', 1_204), metric('wau', 310), metric('reports_opened', 9)],
  ...over,
});
const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });

function show(path: string, body: () => Response) {
  const asked: URLSearchParams[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = new URL(String(input), 'http://x');
    if (url.pathname.endsWith('/auth/session')) return json({ data: sessionFor('admin') });
    if (url.pathname.endsWith('/admin/metrics')) {
      asked.push(url.searchParams);
      return body();
    }
    return new Response('{}', { status: 404 });
  });
  renderApp(<MetricsPage />, { path });
  return asked;
}

describe('Metrics page', () => {
  it('a tile per metric, the zone line, the CSV link and the selected chart', async () => {
    const asked = show('/admin/metrics', () => json({ data: response() }));
    expect(await screen.findByRole('button', { name: /Sign-ups\s*1,204/ })).toBeTruthy();
    expect(asked[0]!.get('granularity')).toBe('day');
    expect(asked[0]!.get('to')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(
      screen.getByRole('button', { name: /Weekly active members\s*310\s*On the last day/ }),
    ).toBeTruthy();
    expect(screen.getByText('All dates are in East Africa Time (UTC+3).')).toBeTruthy();
    const csv = screen.getByRole('link', { name: 'Download CSV' });
    expect(csv.getAttribute('href')).toMatch(
      /\/admin\/metrics\/export\.csv\?from=.+&granularity=day&breakdown=none$/,
    );
    expect(screen.getByRole('img', { name: /^Sign-ups from/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Reports opened/ }));
    expect(await screen.findByRole('img', { name: /^Reports opened from/ })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: /Reports opened/ }).getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('a preset asks for its range; over 120 days the API answers in weeks and says so', async () => {
    const asked = show('/admin/metrics', () => json({ data: response() }));
    await screen.findByRole('button', { name: /Sign-ups/ });
    vi.mocked(globalThis.fetch).mockClear();
    const weeks = () => json({ data: response({ granularity: 'week' }) });
    vi.mocked(globalThis.fetch).mockImplementation(async (input) => {
      const url = new URL(String(input), 'http://x');
      if (url.pathname.endsWith('/admin/metrics')) asked.push(url.searchParams);
      return url.pathname.endsWith('/auth/session') ? json({ data: sessionFor('admin') }) : weeks();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Last 12 months' }));
    await waitFor(() =>
      expect(screen.getByText('Ranges over 120 days are shown by week.')).toBeTruthy(),
    );
    const last = asked.at(-1)!;
    const days = (Date.parse(last.get('to')!) - Date.parse(last.get('from')!)) / 86_400_000 + 1;
    expect(days).toBe(365);
    expect(screen.getByRole('button', { name: 'By day' }).hasAttribute('disabled')).toBe(true);
  });

  it('custom dates over 400 days are not asked for', async () => {
    const asked = show('/admin/metrics', () => json({ data: response() }));
    await screen.findByRole('button', { name: /Sign-ups/ });
    fireEvent.click(screen.getByRole('button', { name: 'Custom dates' }));
    const count = asked.length;
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2024-01-01' } });
    expect(
      await screen.findByText('Choose an end date after the start, up to 400 days later.'),
    ).toBeTruthy();
    expect(screen.getByLabelText('From').getAttribute('aria-invalid')).toBe('true');
    expect(asked.filter((p) => p.get('from') === '2024-01-01')).toEqual([]);
    expect(asked.length).toBeGreaterThanOrEqual(count);
  });

  it('a sector breakdown is asked for and shown as a table; a metric without one shows no choice', async () => {
    const asked = show('/admin/metrics', () =>
      json({
        data: response({
          metrics: [
            {
              ...metric('signups', 1_204),
              breakdown: [
                { value: 'agritech', total: 40, series: [] },
                { value: 'fintech', total: '<5', series: [] },
              ],
            },
            metric('wau', 310),
          ],
        }),
      }),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Sector' }));
    await waitFor(() => expect(asked.at(-1)!.get('breakdown')).toBe('sector'));
    expect(await screen.findByRole('cell', { name: '40' })).toBeTruthy();
    expect(screen.getByRole('rowheader', { name: 'Agriculture and food' })).toBeTruthy();
    expect(screen.getByRole('cell', { name: '<5' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Weekly active members/ }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Sector' })).toBeNull());
    expect(asked.at(-1)!.get('breakdown')).toBe('none');
  });

  it('an error offers to try again', async () => {
    show('/admin/metrics', () => new Response('{}', { status: 500 }));
    expect(await screen.findByRole('button', { name: /try again/i })).toBeTruthy();
  });
});
