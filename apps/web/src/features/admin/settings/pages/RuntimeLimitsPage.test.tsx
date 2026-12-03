import type { RuntimeLimit } from '@ayoungvest/shared';
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../../../test/render-app';
import { sessionFor } from '../../../../test/session';

import { RuntimeLimitsPage } from './RuntimeLimitsPage';

// Admin → Settings → Runtime limits (PP1.13-S05b; D-576 answer 5, D-584 answer 8): grouped tables,
// descriptions with the code and phase, values in words, a policy's rules on one row, an unknown
// code shown as itself, and the tabs.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const LIMITS: RuntimeLimit[] = [
  {
    code: 'rateLimit.report',
    group: 'rateLimits',
    unit: 'requests',
    source: 'P1.11',
    value: 5,
    per: 'user',
    windowSeconds: 60,
  },
  {
    code: 'rateLimit.report',
    group: 'rateLimits',
    unit: 'requests',
    source: 'P1.11',
    value: 5,
    per: 'ip',
    windowSeconds: 60,
  },
  {
    code: 'rateLimit.dataRequest',
    group: 'rateLimits',
    unit: 'requests',
    source: 'P1.12',
    value: 5,
    per: 'user',
    windowSeconds: 86_400,
  },
  {
    code: 'rateLimit.passwordReset',
    group: 'rateLimits',
    unit: 'requests',
    source: 'M0.2',
    value: 5,
    per: 'token',
    windowSeconds: 3_600,
  },
  { code: 'TEAM_CAP', group: 'caps', unit: 'count', source: 'P1.7', value: 50 },
  {
    code: 'NOTIFICATIONS_UNDO_SECONDS',
    group: 'windows',
    unit: 'seconds',
    source: 'P1.4',
    value: 10,
  },
  { code: 'WARNING_WINDOW_MONTHS', group: 'windows', unit: 'months', source: 'P1.11', value: 1 },
  {
    code: 'REQUIRE_SECOND_CURATOR',
    group: 'switches',
    unit: 'switch',
    source: 'P1.10',
    value: false,
  },
  {
    code: 'AUTO_HIDE_THRESHOLDS.project_update',
    group: 'caps',
    unit: 'count',
    source: 'P1.11',
    value: 4,
  },
  { code: 'SOMETHING_NEW_DAYS', group: 'retention', unit: 'days', source: 'P9.9', value: 1 },
];

function serve(answer = () => json({ data: LIMITS })) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = new URL(String(input), 'http://x');
    if (url.pathname.endsWith('/auth/session')) return json({ data: sessionFor('admin') });
    if (url.pathname.endsWith('/admin/runtime-limits')) return answer();
    return new Response('{}', { status: 404 });
  });
  renderApp(<RuntimeLimitsPage />, { path: '/admin/settings/runtime-limits' });
}
const table = (caption: string) => screen.findByRole('table', { name: caption });
const row = (scope: HTMLElement, description: string) =>
  within(scope).getByRole('row', { name: new RegExp(`^${description}`) });

describe('Runtime limits', () => {
  it('groups the limits in tables, in the shared order, with only the groups that have any', async () => {
    serve();
    expect(screen.getByRole('heading', { level: 1, name: 'Runtime limits' })).toBeTruthy();
    await table('Rate limits');
    expect(
      screen.getAllByRole('table').map((t) => t.querySelector('caption')?.textContent),
    ).toEqual(['Rate limits', 'Caps', 'Data retention', 'Time windows', 'Switches']);
    const current = screen.getByRole('link', { name: 'Runtime limits' });
    expect(current.getAttribute('aria-current')).toBe('page');
  });

  it('a policy is one row with a line per rule, in words', async () => {
    serve();
    const rates = await table('Rate limits');
    const report = row(rates, 'Reports sent.');
    expect(report.textContent).toContain('rateLimit.report');
    expect(report.textContent).toContain('Added in P1.11');
    expect(within(report).getByText('5 in 1 minute, per member')).toBeTruthy();
    expect(within(report).getByText('5 in 1 minute, per IP address')).toBeTruthy();
    expect(row(rates, 'Data requests a member sends.').textContent).toContain(
      '5 in 1 day, per member',
    );
    expect(row(rates, 'Attempts to set a new password').textContent).toContain(
      '5 in 1 hour, per link',
    );
  });

  it('config values with their units, switches as On or Off, auto-hide per type', async () => {
    serve();
    const caps = await table('Caps');
    expect(row(caps, 'The default team size').textContent).toContain('50');
    expect(row(caps, 'Reports that hide a project update').textContent).toContain('4');
    const windows = screen.getByRole('table', { name: 'Time windows' });
    expect(row(windows, 'How long “Mark all as read”').textContent).toContain('10 seconds');
    expect(row(windows, 'How far back warnings').textContent).toContain('1 month');
    const switches = screen.getByRole('table', { name: 'Switches' });
    expect(row(switches, 'When on, a curator').textContent).toContain('Off');
  });

  it('a code without a description shows the code', async () => {
    serve();
    const retention = await table('Data retention');
    expect(within(retention).getAllByText('SOMETHING_NEW_DAYS')).toHaveLength(2);
    expect(retention.textContent).toContain('1 day');
  });

  it('a failed load offers to try again', async () => {
    serve(() => json({ error: { code: 'INTERNAL_ERROR', message: 'x', requestId: 'r' } }, 500));
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});
