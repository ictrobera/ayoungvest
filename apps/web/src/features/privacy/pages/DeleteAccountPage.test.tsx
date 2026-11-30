import type { DeletionPreviewDto } from '@ayoungvest/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setupAppTest } from '../../../test/render-app';
import { sessionFor } from '../../../test/session';

import { DeleteAccountPage } from './DeleteAccountPage';

import { createQueryClient } from '@/shared/api/query-client';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';

// Settings → Delete account (PP1.12-S06a; PRF-08; A-6, D-552).

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
vi.setConfig({ testTimeout: 15_000 });

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
const PREVIEW: DeletionPreviewDto = {
  graceDays: 7,
  soloProjects: [{ id: 'p1', title: 'Solo Lab' }],
  sharedProjects: [
    { id: 'p2', title: 'Team Farm', outcome: { kind: 'transfer', newOwnerName: 'Bontu' } },
    { id: 'p3', title: 'Old Shop', outcome: { kind: 'archive' } },
  ],
  updates: [
    {
      id: 'u1',
      projectTitle: 'Team Farm',
      excerpt: 'Harvest news',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'u2',
      projectTitle: 'Team Farm',
      excerpt: 'Rain plans',
      createdAt: new Date().toISOString(),
    },
  ],
  modules: [],
  underReview: true,
};

function fakeApi() {
  let reauthed = false;
  const sent: unknown[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.endsWith('/auth/session')) return json(200, { data: sessionFor('member') });
    if (url.endsWith('/me/account/deletion-preview')) return json(200, { data: PREVIEW });
    if (url.endsWith('/auth/reauthenticate')) {
      reauthed = true;
      return json(204);
    }
    if (url.endsWith('/me/account/delete-request')) {
      if (!reauthed) {
        return json(403, { error: { code: 'REAUTH_REQUIRED', message: 'x', requestId: 'r' } });
      }
      sent.push(JSON.parse(String(init?.body)));
      return json(202, { data: { emailSent: true } });
    }
    return json(404, { error: { code: 'ROUTE_NOT_FOUND', message: 'x', requestId: 'r' } });
  });
  return sent;
}

function renderPage() {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <ThemeProvider>
        <I18nextProvider i18n={i18next}>
          <MemoryRouter>
            <DeleteAccountPage />
          </MemoryRouter>
        </I18nextProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('DeleteAccountPage (PP1.12-S06a)', () => {
  it('explains what is deleted, what passes on and what stays', async () => {
    fakeApi();
    renderPage();
    expect(
      await screen.findByRole('heading', { name: 'You have 7 days to change your mind' }),
    ).toBeTruthy();
    expect(screen.getByText('Solo Lab')).toBeTruthy();
    expect(screen.getByText('Bontu becomes the owner.')).toBeTruthy();
    expect(
      screen.getByText('No other admin is on the team, so the project is archived.'),
    ).toBeTruthy();
    expect(screen.getByText(/being reviewed by moderators/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Read the Privacy Notice' })).toBeTruthy();
  });

  it('needs the confirmation word, then the password, and sends the chosen updates', async () => {
    const sent = fakeApi();
    renderPage();
    fireEvent.click(await screen.findByLabelText('Delete all my project updates'));
    fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }));
    expect(await screen.findByText('Type DELETE exactly to confirm.')).toBeTruthy();
    expect(sent).toHaveLength(0);

    fireEvent.change(screen.getByLabelText('Type DELETE to confirm'), {
      target: { value: 'DELETE' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }));
    expect(await screen.findByRole('dialog', { name: "Confirm it's you" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Current password'), {
      target: { value: 'my password' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeTruthy();
    await waitFor(() =>
      expect(sent).toEqual([{ deleteUpdateIds: ['u1', 'u2'], deleteAllUpdates: true }]),
    );
  });
});
