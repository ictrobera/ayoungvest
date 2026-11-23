import type { CurationOpportunityDto } from '@ayoungvest/shared';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../../test/render-app';
import { sessionFor } from '../../../test/session';

import { InlineSourceDialog } from './components/InlineSourceDialog';
import { LifecycleActions } from './components/LifecycleActions';

// The listing's actions and inline source registration (PP1.10-S08c; OPP-01–03, OPP-07 hooks,
// C-6): only the actions its state allows; publishing lists every reason it can't go live yet;
// hiding needs a reason; a domain already registered is named.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const ID = '0190a000-0000-7000-8000-000000000001';
const listing = (over: Partial<CurationOpportunityDto> = {}) =>
  ({ id: ID, status: 'draft', hidden: false, ...over }) as CurationOpportunityDto;
const OPEN = listing({ status: 'open' });
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function mock(answer: (path: string, body: unknown) => Response) {
  const calls: { path: string; body: unknown }[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input), 'http://x');
    if (url.pathname.endsWith('/auth/session')) return json(200, { data: sessionFor('admin') });
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ path: url.pathname, body });
    return answer(url.pathname, body);
  });
  return calls;
}

describe('the action bar', () => {
  it('a draft: publish, mark checked, archive, hide (no close)', async () => {
    mock(() => json(200, { data: listing() }));
    renderApp(<LifecycleActions listing={listing()} />);
    for (const name of ['Publish', 'Mark as checked', 'Archive', 'Hide']) {
      expect(await screen.findByRole('button', { name })).toBeTruthy();
    }
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
  });

  it('lists every reason a draft can’t be published yet', async () => {
    mock(() =>
      json(422, {
        error: {
          code: 'OPPORTUNITY_NOT_PUBLISHABLE',
          message: 'x',
          requestId: 'r',
          details: { fieldErrors: {}, problems: ['REQUIRED:title', 'SOURCE_DOMAIN_MISMATCH'] },
        },
      }),
    );
    renderApp(<LifecycleActions listing={listing()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Publish' }));
    expect(await screen.findByText('This listing can’t be published yet:')).toBeTruthy();
    expect(screen.getByText('Title is missing.')).toBeTruthy();
    expect(screen.getByText('The link isn’t on one of the source’s domains.')).toBeTruthy();
  });

  it('hiding needs a reason of at least 5 characters, sent with the request', async () => {
    const calls = mock(() => json(200, { data: listing({ hidden: true }) }));
    renderApp(<LifecycleActions listing={OPEN} />);
    expect(await screen.findByRole('button', { name: 'Close' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
    await screen.findByRole('dialog', { name: 'Hide this listing' });
    fireEvent.change(screen.getByLabelText('Reason (at least 5 characters)'), {
      target: { value: 'Scam' },
    });
    expect(
      (screen.getAllByRole('button', { name: 'Hide' }).at(-1) as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.change(screen.getByLabelText('Reason (at least 5 characters)'), {
      target: { value: 'Reported as a scam' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Hide' }).at(-1)!);
    await waitFor(() =>
      expect(calls).toContainEqual({
        path: `/api/v1/curation/opportunities/${ID}/hide`,
        body: { reason: 'Reported as a scam' },
      }),
    );
  });
});

describe('registering a source inline', () => {
  it('sends the domains as a list and hands back the new source', async () => {
    const calls = mock(() => json(201, { data: { id: 'src-1', name: 'Example Trust' } }));
    const created: string[] = [];
    renderApp(
      <InlineSourceDialog open onOpenChange={() => {}} onCreated={(s) => created.push(s.id)} />,
    );
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Example Trust' } });
    fireEvent.change(screen.getByLabelText(/^Domains/), {
      target: { value: 'example.org, apply.example.org' },
    });
    fireEvent.change(screen.getByLabelText('What the terms allow'), {
      target: { value: 'link_and_summary' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Register source' }));
    await waitFor(() => expect(created).toEqual(['src-1']));
    expect(calls[0]?.body).toMatchObject({
      name: 'Example Trust',
      domains: ['example.org', 'apply.example.org'],
      permittedUse: 'link_and_summary',
    });
  });

  it('names the domains already registered to another source', async () => {
    mock(() =>
      json(409, {
        error: {
          code: 'SOURCE_DOMAIN_TAKEN',
          message: 'x',
          requestId: 'r',
          details: { domains: ['example.org'] },
        },
      }),
    );
    renderApp(<InlineSourceDialog open onOpenChange={() => {}} onCreated={() => {}} />);
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Other' } });
    fireEvent.change(screen.getByLabelText(/^Domains/), { target: { value: 'example.org' } });
    fireEvent.click(screen.getByRole('button', { name: 'Register source' }));
    expect(
      await screen.findByText('Already registered to another source: example.org'),
    ).toBeTruthy();
  });
});
