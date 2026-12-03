import type { AdminSettingsResponse } from '@ayoungvest/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../../../test/render-app';
import { sessionFor } from '../../../../test/session';

import { SettingsPage } from './SettingsPage';

import { ToastHost } from '@/shared/ui/toast';

// Admin → Settings (PP1.13-S05a; ADM-01; D-574, D-582): every key in its own card, saved with the
// password check, "Setting saved.", the server's problems in words, and the banner editor (EAT
// times sent as UTC, preview, remove).

beforeAll(async () => {
  await setupAppTest();
  await Promise.all([import('sonner'), import('@/shared/ui/sonner')]); // lazy toast chunks
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const settings = (banner: unknown = null): AdminSettingsResponse => ({
  reportingTz: 'Africa/Addis_Ababa',
  settings: [
    {
      key: 'legal.currentVersions',
      value: { terms: '1', code_of_conduct: '2' },
      readOnly: true,
      updatedAt: null,
    },
    { key: 'opportunities.recheckDays', value: 30, readOnly: false, updatedAt: null },
    { key: 'moderation.urgentReasons', value: ['scam_fraud'], readOnly: false, updatedAt: null },
    { key: 'support.scamGuidanceUrl', value: null, readOnly: false, updatedAt: null },
    { key: 'site.announcementBanner', value: banner, readOnly: false, updatedAt: null },
  ],
});

type Put = { key: string; value: unknown };

function serve({ banner = null as unknown, answer = () => json({ data: {} }) } = {}) {
  const puts: Put[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input), 'http://x');
    if (url.pathname.endsWith('/auth/session')) return json({ data: sessionFor('admin') });
    if (url.pathname.endsWith('/admin/settings')) return json({ data: settings(banner) });
    const put = /\/admin\/settings\/(.+)$/.exec(url.pathname);
    if (put && init?.method === 'PUT') {
      puts.push({ key: put[1]!, value: JSON.parse(String(init.body)).value });
      return answer();
    }
    return new Response('{}', { status: 404 });
  });
  renderApp(
    <>
      <ToastHost />
      <SettingsPage />
    </>,
    { path: '/admin/settings' },
  );
  return puts;
}
const card = (name: string) => screen.getByRole('heading', { name }).closest('section')!;

describe('Platform settings', () => {
  it('shows every setting; the legal versions link to their documents', async () => {
    serve();
    expect(await screen.findByText('No banner is set.')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Platform settings' })).toBeTruthy();
    expect(screen.getByLabelText('Days before a listing is rechecked')).toHaveProperty(
      'value',
      '30',
    );
    const legal = card('Current legal versions');
    expect(within(legal).getByRole('link', { name: 'Terms of Service' }).getAttribute('href')).toBe(
      '/legal/terms/1',
    );
    // A stored type that differs from its page's slug.
    expect(within(legal).getByRole('link', { name: 'Code of Conduct' }).getAttribute('href')).toBe(
      '/legal/conduct/2',
    );
  });

  it('saves the recheck days and says so', async () => {
    const puts = serve({
      answer: () => json({ data: { key: 'opportunities.recheckDays', value: 45 } }),
    });
    const days = await screen.findByLabelText('Days before a listing is rechecked');
    fireEvent.change(days, { target: { value: '45' } });
    fireEvent.click(within(card('Opportunity rechecks')).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(puts).toEqual([{ key: 'opportunities.recheckDays', value: 45 }]));
    expect(await screen.findByText('Setting saved.')).toBeTruthy();
  });

  it('scam or fraud stays urgent; another reason is added in list order', async () => {
    const puts = serve();
    const scam = await screen.findByRole('checkbox', { name: 'Scam or fraud' });
    expect(scam.getAttribute('aria-checked')).toBe('true');
    expect(scam.hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Harassment' }));
    fireEvent.click(
      within(card('Report reasons treated as urgent')).getByRole('button', { name: 'Save' }),
    );
    await waitFor(() =>
      expect(puts).toEqual([
        { key: 'moderation.urgentReasons', value: ['scam_fraud', 'harassment'] },
      ]),
    );
  });

  it("the server's problem is shown in words", async () => {
    serve({
      answer: () =>
        json(
          {
            error: {
              code: 'VALIDATION_FAILED',
              message: 'errors:VALIDATION_FAILED',
              details: { fieldErrors: { value: ['HTTPS_REQUIRED'] } },
              requestId: 'r1',
            },
          },
          422,
        ),
    });
    fireEvent.change(await screen.findByLabelText('Link'), { target: { value: 'http://x.org' } });
    fireEvent.click(within(card('Scam guidance link')).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Use a link that starts with https://.')).toBeTruthy();
  });
});

describe('banner editor', () => {
  it('sends EAT times as UTC, with a preview; the server sets the ID', async () => {
    const puts = serve();
    fireEvent.change(await screen.findByLabelText('Text in English'), {
      target: { value: 'Maintenance on Saturday.' },
    });
    fireEvent.change(screen.getByLabelText('Starts'), { target: { value: '2030-01-05T20:00' } });
    fireEvent.change(screen.getByLabelText('Ends'), { target: { value: '2030-01-06T06:00' } });
    expect(screen.getByText(/^Jan 5, 2030.*5:00.*PM UTC$/)).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Warning (stays until it ends)' }));
    const preview = screen.getByRole('region', { name: 'Announcement' });
    expect(within(preview).getByText('Maintenance on Saturday.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save banner' }));
    await waitFor(() =>
      expect(puts).toEqual([
        {
          key: 'site.announcementBanner',
          value: {
            texts: { en: 'Maintenance on Saturday.' },
            level: 'warning',
            linkUrl: null,
            startsAt: '2030-01-05T17:00:00.000Z',
            endsAt: '2030-01-06T03:00:00.000Z',
            audience: 'everyone',
          },
        },
      ]),
    );
  });

  it('problems next to their fields; nothing sent', async () => {
    const puts = serve();
    fireEvent.change(await screen.findByLabelText('Link (optional, https)'), {
      target: { value: 'http://status.example.org' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save banner' }));
    expect(await screen.findAllByText('This is needed.')).toHaveLength(3); // text, start, end
    expect(screen.getByText('Use a link that starts with https://.')).toBeTruthy();
    expect(screen.getByLabelText('Text in English').getAttribute('aria-invalid')).toBe('true');
    expect(puts).toEqual([]);
  });

  it('an existing banner shows in EAT and can be removed', async () => {
    const puts = serve({
      banner: {
        id: 'b1',
        texts: { en: 'Old news.' },
        level: 'info',
        linkUrl: null,
        startsAt: '2030-01-05T17:00:00.000Z',
        endsAt: '2030-01-06T03:00:00.000Z',
        audience: 'signed_in',
      },
    });
    expect(await screen.findByLabelText('Starts')).toHaveProperty('value', '2030-01-05T20:00');
    expect(
      screen.getByRole('radio', { name: 'Signed-in members only' }).getAttribute('aria-checked'),
    ).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Remove banner' }));
    await waitFor(() => expect(puts).toEqual([{ key: 'site.announcementBanner', value: null }]));
  });
});
