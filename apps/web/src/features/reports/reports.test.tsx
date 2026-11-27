import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../test/render-app';
import { ProfileMoreMenu } from '../network/components/ProfileMoreMenu';

import { ReportMenu } from './components/ReportMenu';
import { MyReportsPage } from './pages/MyReportsPage';

// Reporting (PP1.11-S07a; TRS-01; D-495): the ⋯ menu's Report, the dialog with reasons and hints,
// the API's error texts, and My reports.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type Call = { method: string; path: string; body?: unknown };
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function api(answer: (call: Call) => Response | undefined, signedIn = true) {
  const calls: Call[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const path = new URL(String(input), 'http://x').pathname.replace(/^\/api\/v1/, '');
    if (path === '/auth/session') {
      return json(200, {
        data: signedIn
          ? { user: { id: 'me', email: 'me@example.com', emailVerified: true }, csrfToken: 'c' }
          : { user: null, csrfToken: null },
      });
    }
    const call = {
      method: init?.method ?? 'GET',
      path:
        new URL(String(input), 'http://x').pathname.replace(/^\/api\/v1/, '') +
        new URL(String(input), 'http://x').search,
      ...(init?.body ? { body: JSON.parse(String(init.body)) as unknown } : {}),
    };
    calls.push(call);
    return answer(call) ?? new Response(null, { status: 204 });
  });
  return calls;
}

const OPPORTUNITY = 'opportunity' as const;
const ID = 'o1';
const ABEL = { id: 'abel', name: 'Abel' };
const openDialog = async () => {
  fireEvent.pointerDown(await screen.findByRole('button', { name: 'More actions' }), {
    button: 0,
    ctrlKey: false,
  });
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Report' }));
  return screen.findByRole('dialog', { name: 'Report opportunity' });
};

describe('the Report dialog', () => {
  it('sends the reason and details, then closes', async () => {
    const calls = api((call) =>
      call.method === 'POST' ? json(201, { data: { id: 'r1' } }) : undefined,
    );
    renderApp(<ReportMenu targetType={OPPORTUNITY} targetId={ID} />);
    await openDialog();
    expect(
      screen.getByText('Asks for money or personal details, fake funding or job offers'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Send report' }));
    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      'Choose what the problem is.',
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Scam or fraud' }));
    fireEvent.change(screen.getByLabelText('Details (optional)'), {
      target: { value: 'Fee upfront' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send report' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(calls.find((c) => c.method === 'POST')).toEqual({
      method: 'POST',
      path: '/reports',
      body: {
        targetType: 'opportunity',
        targetId: 'o1',
        reason: 'scam_fraud',
        details: 'Fee upfront',
      },
    });
  });

  it('shows the API’s message (already reported) and stays open', async () => {
    api((call) =>
      call.method === 'POST'
        ? json(409, {
            error: { code: 'ALREADY_REPORTED', message: 'x', requestId: 'r', details: {} },
          })
        : undefined,
    );
    renderApp(<ReportMenu targetType={OPPORTUNITY} targetId={ID} />);
    await openDialog();
    fireEvent.click(screen.getByRole('radio', { name: 'Spam' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send report' }));
    expect(
      await screen.findByText('You’ve already reported this. Thank you — we’ll review it.'),
    ).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('is not offered to visitors', async () => {
    api(() => undefined, false);
    renderApp(<ReportMenu targetType={OPPORTUNITY} targetId={ID} />);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'More actions' })).toBeNull());
  });
});

describe('My reports', () => {
  it('lists the type, reason, date, status and a link while visible', async () => {
    api((call) =>
      call.path.startsWith('/me/reports')
        ? json(200, {
            data: [
              {
                id: 'r1',
                targetType: 'post',
                reason: 'spam',
                status: 'open',
                createdAt: '2026-11-20T10:00:00Z',
                href: '/posts/p1',
              },
              {
                id: 'r2',
                targetType: 'profile',
                reason: 'impersonation',
                status: 'reviewed',
                createdAt: '2026-11-19T10:00:00Z',
                href: null,
              },
            ],
            nextCursor: null,
          })
        : undefined,
    );
    renderApp(<MyReportsPage />);
    expect(await screen.findByText('Post')).toBeTruthy();
    expect(screen.getByText('Open')).toBeTruthy();
    expect(screen.getByText('Reviewed')).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'View' })).toHaveLength(1);
  });
});

describe('also report (S07b, D-497)', () => {
  it('blocking with “Also report” reports first, then blocks', async () => {
    const calls = api((call) =>
      call.path === '/reports' ? json(201, { data: { id: 'r1' } }) : undefined,
    );
    renderApp(<ProfileMoreMenu userId={ABEL.id} name={ABEL.name} stay />);
    fireEvent.pointerDown(await screen.findByRole('button', { name: 'More actions for Abel' }), {
      button: 0,
      ctrlKey: false,
    });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Block' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Also report Abel' }));
    const block = screen.getByRole('button', { name: 'Block Abel' });
    expect(block).toHaveProperty('disabled', true); // a reason first
    fireEvent.click(screen.getByRole('radio', { name: 'Harassment' }));
    fireEvent.click(block);
    const blocked = `/blocks/${ABEL.id}`;
    await waitFor(() => expect(calls.some((c) => c.path === blocked)).toBe(true));
    const order = calls.filter((c) => c.method !== 'GET').map((c) => c.path);
    expect(order).toEqual(['/reports', blocked]);
    expect(calls[0]!.body).toMatchObject({ targetType: 'profile', reason: 'harassment' });
  });
});
