import type { CurationOpportunityDto } from '@ayoungvest/shared';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../../test/render-app';
import { sessionFor } from '../../../test/session';

import { VerificationActions } from './components/VerificationActions';

// Verification on the listing's page (PP1.10-S09b; OPP-01; D-422): how it was checked and a note;
// the second-curator rule's message; removing the label with a reason.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const ID = '0190a000-0000-7000-8000-000000000001';
const UNVERIFIED = {
  id: ID,
  verificationStatus: 'unverified',
  verifiedAt: null,
} as CurationOpportunityDto;
const VERIFIED = {
  id: ID,
  verificationStatus: 'verified',
  verifiedAt: '2026-11-25T09:00:00.000Z',
} as CurationOpportunityDto;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function mock(answer: () => Response) {
  const calls: { path: string; body: unknown }[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input), 'http://x');
    if (url.pathname.endsWith('/auth/session')) return json(200, { data: sessionFor('admin') });
    calls.push({
      path: url.pathname,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    return answer();
  });
  return calls;
}

describe('verification', () => {
  it('verifies with how it was checked and a note of at least 5 characters', async () => {
    const calls = mock(() => json(200, { data: VERIFIED }));
    renderApp(<VerificationActions listing={UNVERIFIED} />);
    expect(await screen.findByText('Not verified yet.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }));
    await screen.findByRole('dialog', { name: 'Verify this listing' });
    fireEvent.click(screen.getByRole('radio', { name: 'Contacted the organization' }));
    const note = screen.getByLabelText('What you checked (at least 5 characters)');
    fireEvent.change(note, { target: { value: 'ok' } });
    const confirm = screen.getAllByRole('button', { name: 'Verify' }).at(-1) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(note, { target: { value: 'Called the program office.' } });
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(calls).toContainEqual({
        path: `/api/v1/curation/opportunities/${ID}/verify`,
        body: { method: 'contacted_organization', note: 'Called the program office.' },
      }),
    );
  });

  it('tells the creator or last editor that another curator must verify it', async () => {
    mock(() =>
      json(403, { error: { code: 'SECOND_CURATOR_REQUIRED', message: 'x', requestId: 'r' } }),
    );
    renderApp(<VerificationActions listing={UNVERIFIED} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Verify' }));
    fireEvent.change(screen.getByLabelText('What you checked (at least 5 characters)'), {
      target: { value: 'All fields checked.' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Verify' }).at(-1)!);
    expect(
      await screen.findByText(
        'Another curator must verify this listing, because you created or last edited it.',
      ),
    ).toBeTruthy();
  });

  it('a verified listing shows its date and can lose the label with a reason', async () => {
    const calls = mock(() => json(200, { data: UNVERIFIED }));
    renderApp(<VerificationActions listing={VERIFIED} />);
    expect(await screen.findByText('Verified by curators on Nov 25, 2026')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove verification' }));
    fireEvent.change(await screen.findByLabelText('Reason (at least 5 characters)'), {
      target: { value: 'Deadline changed at the source' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove verification' }).at(-1)!);
    await waitFor(() =>
      expect(calls).toContainEqual({
        path: `/api/v1/curation/opportunities/${ID}/unverify`,
        body: { reason: 'Deadline changed at the source' },
      }),
    );
  });
});
