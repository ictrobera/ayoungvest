import type { Profile } from '@ayoungvest/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setupAppTest } from '../../../test/render-app';
import { sessionFor } from '../../../test/session';

import { routes } from '@/app/router';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';

// Entry editors (PP1.3-S14, PRF-02, ACC-A-01, D-271): add with checks, edit, delete after a
// confirmation, Move up / Move down announced and saved, dates in the chosen calendar.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
vi.setConfig({ testTimeout: 20_000 });
const SLOW = { timeout: 15_000 };

const ME = '0190a000-0000-7000-8000-0000000000bb';
const job = (id: string, title: string) => ({
  id,
  title,
  organization: 'Sensa',
  countryCode: null,
  startDate: '2024-03',
  endDate: null,
  isCurrent: true,
  description: null,
});
const PROFILE: Profile = {
  userId: ME,
  displayName: 'Hanna Girma',
  headline: null,
  bio: null,
  statusLine: null,
  countryCode: null,
  city: null,
  avatarUrl: null,
  tags: { role: [], interest: [], sector: [], lookingFor: [], canHelpWith: [] },
  languages: [],
  skills: [],
  links: [],
  experiences: [job('x1', 'Lead engineer'), job('x2', 'Field engineer')],
  educations: [],
  publications: [],
  projects: [],
  visibility: 'members',
  onboardingCompleted: true,
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
type Call = { method: string; path: string; body: unknown };

function open(calendar = 'gregorian') {
  const calls: Call[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input), 'http://x');
    const path = url.pathname.replace(/^\/api\/v1/, '');
    const method = init?.method ?? 'GET';
    if (path === '/auth/session') {
      const session = sessionFor('member');
      const user = session.user && { ...session.user, id: ME, calendar };
      return json(200, { data: { ...session, user } });
    }
    if (path === '/me/profile' && method === 'GET') return json(200, { data: PROFILE });
    // Other reads (e.g. the bell's unread count) are not what these tests check.
    if (method === 'GET') return json(200, { data: { count: 0 } });
    const body = init?.body ? (JSON.parse(String(init.body)) as unknown) : undefined;
    calls.push({ method, path, body });
    if (method === 'DELETE' || method === 'PUT') return new Response(null, { status: 204 });
    return json(method === 'POST' ? 201 : 200, { data: { id: 'new', ...(body as object) } });
  });
  const router = createMemoryRouter(routes, { initialEntries: ['/profile/edit'] });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ThemeProvider>
        <I18nextProvider i18n={i18next}>
          <RouterProvider router={router} />
        </I18nextProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
  return { calls };
}

const ready = () => screen.findByRole('heading', { level: 2, name: 'Experience' }, SLOW);
const typeIn = (dialog: HTMLElement, label: string, value: string) =>
  fireEvent.change(within(dialog).getByLabelText(label), { target: { value } });

describe('entry editors', () => {
  it('checks a new experience, then saves it', async () => {
    const { calls } = open();
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Add experience' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add experience' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(await within(dialog).findAllByText('Fill in this field.')).toHaveLength(2);
    expect(within(dialog).getByText('Choose a month and enter the year.')).toBeTruthy();
    expect(calls).toHaveLength(0);

    typeIn(dialog, 'Job title', 'Founder');
    typeIn(dialog, 'Organization', 'Sensa');
    // The start date is the first month and year pair.
    fireEvent.change(within(dialog).getAllByLabelText('Month')[0]!, { target: { value: '9' } });
    fireEvent.change(within(dialog).getAllByLabelText('Year')[0]!, { target: { value: '2022' } });
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'I work here now' }));
    expect(within(dialog).queryByText('End date')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toEqual({
      method: 'POST',
      path: '/me/experiences',
      body: {
        title: 'Founder',
        organization: 'Sensa',
        countryCode: null,
        startDate: '2022-09',
        isCurrent: true,
        endDate: null,
        description: '',
      },
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('with the Ethiopian calendar, dates are picked in Ethiopian months', async () => {
    const { calls } = open('ethiopian');
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Lead engineer' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Lead engineer' });
    const month = within(dialog).getAllByLabelText('Month')[0] as HTMLSelectElement;
    expect(month.selectedOptions[0]!.textContent).toBe('Megabit');
    expect(within(dialog).queryByRole('option', { name: 'Pagume' })).toBeNull();
    fireEvent.change(month, { target: { value: '1' } }); // Meskerem 2016 → September 2023
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({
      method: 'PATCH',
      path: '/me/experiences/x1',
      body: { startDate: '2023-09' },
    });
  });

  it('moves an entry with the buttons, announces it and saves the order', async () => {
    const { calls } = open();
    await ready();
    expect(
      (screen.getByRole('button', { name: 'Move Lead engineer up' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Move Lead engineer down' }));
    expect(screen.getByText('Lead engineer moved to position 2 of 2.')).toBeTruthy();
    await waitFor(() =>
      expect(calls).toEqual([
        { method: 'PUT', path: '/me/experiences/order', body: { ids: ['x2', 'x1'] } },
      ]),
    );
  });

  it('deletes only after the confirmation naming the entry', async () => {
    const { calls } = open();
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Field engineer' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete this entry?' });
    expect(within(dialog).getByText(/“Field engineer” will be removed/)).toBeTruthy();
    expect(calls).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete entry' }));
    await waitFor(() =>
      expect(calls).toEqual([{ method: 'DELETE', path: '/me/experiences/x2', body: undefined }]),
    );
  });
});
