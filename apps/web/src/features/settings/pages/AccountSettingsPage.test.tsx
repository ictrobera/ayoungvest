import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setupAppTest } from '../../../test/render-app';
import { sessionFor } from '../../../test/session';

import { AccountSettingsPage } from './AccountSettingsPage';

import { createQueryClient } from '@/shared/api/query-client';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';

// Account settings with the re-authentication dialog (PP1.1-S13, SEC-03; copy D-247).

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
const err = (status: number, code: string) =>
  json(status, { error: { code, message: code, requestId: 'r' } });

/** First change → 403 REAUTH_REQUIRED; after a good reauth the retry → 204. */
function fakeApi(reauthAnswer: () => Response = () => json(204)) {
  let reauthed = false;
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith('/auth/session')) return json(200, { data: sessionFor('member') });
    if (url.endsWith('/auth/reauthenticate')) {
      const res = reauthAnswer();
      if (res.status === 204) reauthed = true;
      return res;
    }
    if (url.endsWith('/auth/password/change')) {
      return reauthed ? json(204) : err(403, 'REAUTH_REQUIRED');
    }
    return err(404, 'ROUTE_NOT_FOUND');
  });
}

function renderPage() {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <ThemeProvider>
        <I18nextProvider i18n={i18next}>
          <MemoryRouter>
            <AccountSettingsPage />
          </MemoryRouter>
        </I18nextProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

async function fillAndSubmit(newPassword: string, confirm = newPassword) {
  fireEvent.input(await screen.findByLabelText('New password'), {
    target: { value: newPassword },
  });
  fireEvent.input(screen.getByLabelText('Confirm new password'), { target: { value: confirm } });
  fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
}

describe('AccountSettingsPage (PP1.1-S13)', () => {
  it('shows the email read-only and the approved texts', async () => {
    fakeApi();
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Account' })).toBeTruthy();
    expect(await screen.findByText('member@example.com')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Change password' })).toBeTruthy();
  });

  it('a mismatch is an inline error, without calling the API', async () => {
    const api = fakeApi();
    renderPage();
    await fillAndSubmit('a long enough pass', 'something else here');
    expect(await screen.findByText("The passwords don't match.")).toBeTruthy();
    expect(api.mock.calls.some(([url]) => String(url).endsWith('/auth/password/change'))).toBe(
      false,
    );
  });

  it('REAUTH_REQUIRED opens the dialog; the right password retries once and succeeds', async () => {
    const api = fakeApi();
    renderPage();
    await fillAndSubmit('a long enough pass');
    expect(await screen.findByRole('dialog', { name: "Confirm it's you" })).toBeTruthy();
    expect(
      screen.getByText('For your security, please enter your password again to continue.'),
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Current password'), {
      target: { value: 'current password' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(
      await screen.findByText('Password changed. Your other devices were signed out.'),
    ).toBeTruthy();
    const changes = api.mock.calls.filter(([url]) => String(url).endsWith('/auth/password/change'));
    expect(changes).toHaveLength(2); // the first attempt and the one retry
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('a wrong current password shows the approved message and keeps the dialog open', async () => {
    fakeApi(() => err(401, 'INVALID_CREDENTIALS'));
    renderPage();
    await fillAndSubmit('a long enough pass');
    fireEvent.change(await screen.findByLabelText('Current password'), {
      target: { value: 'wrong' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(
      await screen.findByText("That email or password isn't right. Check them and try again."),
    ).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('Cancel closes the dialog and changes nothing', async () => {
    fakeApi();
    renderPage();
    await fillAndSubmit('a long enough pass');
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByText('Password changed. Your other devices were signed out.')).toBeNull();
  });
});
