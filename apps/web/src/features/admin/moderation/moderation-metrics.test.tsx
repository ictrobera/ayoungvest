import type { ModerationMetricsResponse } from '@ayoungvest/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../../test/render-app';
import { sessionFor, type TestRole } from '../../../test/session';
import { OverdueRequestsNotice } from '../layout/OverdueRequestsNotice';

import { ModerationMetricsPage } from './pages/ModerationMetricsPage';

// PP1.13-S04b (ADM-02; D-572, D-578 answers 4 and 5): the moderators' Metrics tab and the overdue
// data-requests notice on admin pages.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });

const moderation = (over: Partial<ModerationMetricsResponse> = {}): ModerationMetricsResponse => ({
  from: '2026-11-03',
  to: '2026-12-02',
  granularity: 'day',
  breakdown: 'none',
  reportingTz: 'Africa/Addis_Ababa',
  utcOffset: 'UTC+3',
  queues: ['moderation'],
  metrics: [
    { key: 'reports_opened', total: 14, series: [{ period: '2026-12-02', value: 14 }] },
    { key: 'reports_closed', total: 11, series: [{ period: '2026-12-02', value: 11 }] },
    {
      key: 'moderation_actions',
      total: 9,
      series: [{ period: '2026-12-02', value: 9 }],
      breakdown: [
        { value: 'hide_content', total: 6, series: [] },
        { value: 'warn_user', total: '<5', series: [] },
      ],
    },
  ],
  resolution: { cases: 11, medianHours: 5.5 },
  overdueUrgentCases: 2,
  ...over,
});

function serve(role: TestRole, routes: Record<string, () => Response>) {
  const asked: URL[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = new URL(String(input), 'http://x');
    asked.push(url);
    if (url.pathname.endsWith('/auth/session')) return json({ data: sessionFor(role) });
    const hit = Object.entries(routes).find(([path]) => url.pathname.endsWith(path));
    return hit ? hit[1]() : new Response('{}', { status: 404 });
  });
  return asked;
}

describe('Moderation → Metrics', () => {
  it('a moderator: their queue, the median time with its cases, overdue urgent cases now', async () => {
    serve('moderator', { '/moderation/metrics': () => json({ data: moderation() }) });
    renderApp(<ModerationMetricsPage />, { path: '/admin/moderation/metrics' });
    expect(await screen.findByText('These count the cases in the moderation queue.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Reports opened\s*14/ })).toBeTruthy();
    expect(screen.getByText('Median time to resolution').parentElement!.textContent).toBe(
      'Median time to resolution5.5 hours11 cases resolved',
    );
    expect(screen.getByText('Overdue urgent cases').parentElement!.textContent).toBe(
      'Overdue urgent cases2Right now',
    );
    expect(screen.getByRole('link', { name: 'Metrics' }).getAttribute('aria-current')).toBe('page');
  });

  it('actions by type, asked for with breakdown=type', async () => {
    const asked = serve('moderator', {
      '/moderation/metrics': () => json({ data: moderation() }),
    });
    renderApp(<ModerationMetricsPage />, {
      path: '/admin/moderation/metrics?metric=moderation_actions',
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Type' }));
    await waitFor(() =>
      expect(
        asked.some(
          (u) =>
            u.pathname.endsWith('/moderation/metrics') &&
            u.searchParams.get('breakdown') === 'type',
        ),
      ).toBe(true),
    );
    const table = await screen.findByRole('table');
    expect(within(table).getByText('Hidden')).toBeTruthy();
    expect(within(table).getByText('<5')).toBeTruthy();
  });

  it('an admin: every queue; no median when nothing was resolved', async () => {
    serve('admin', {
      '/moderation/metrics': () =>
        json({
          data: moderation({
            queues: ['moderation', 'admin'],
            resolution: { cases: 0, medianHours: null },
          }),
        }),
    });
    renderApp(<ModerationMetricsPage />, { path: '/admin/moderation/metrics' });
    expect(await screen.findByText('These count every queue.')).toBeTruthy();
    expect(screen.getByText('Median time to resolution').parentElement!.textContent).toBe(
      'Median time to resolution—0 cases resolved',
    );
  });
});

describe('overdue data-requests notice', () => {
  it('admins see the count and a link to the overdue requests', async () => {
    serve('admin', {
      '/admin/system/status': () =>
        json({ data: { deadLetteredEvents: 0, overdueDataRequests: 2 } }),
    });
    renderApp(<OverdueRequestsNotice />, { path: '/admin/users' });
    expect(await screen.findByText('2 data requests are past their due date.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Review data requests' }).getAttribute('href')).toBe(
      '/admin/data-requests?overdue=1',
    );
  });

  it('nothing when none are overdue', async () => {
    const asked = serve('admin', {
      '/admin/system/status': () =>
        json({ data: { deadLetteredEvents: 0, overdueDataRequests: 0 } }),
    });
    renderApp(<OverdueRequestsNotice />, { path: '/admin/users' });
    await waitFor(() =>
      expect(asked.some((u) => u.pathname.endsWith('/admin/system/status'))).toBe(true),
    );
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('moderators never ask (the status is admins only)', async () => {
    const asked = serve('moderator', {});
    renderApp(<OverdueRequestsNotice />, { path: '/admin/users' });
    await waitFor(() => expect(asked.some((u) => u.pathname.endsWith('/auth/session'))).toBe(true));
    expect(asked.some((u) => u.pathname.endsWith('/admin/system/status'))).toBe(false);
    expect(screen.queryByRole('status')).toBeNull();
  });
});
