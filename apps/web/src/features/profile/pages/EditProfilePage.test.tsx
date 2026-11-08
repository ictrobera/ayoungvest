import type { Profile } from '@ayoungvest/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setupAppTest } from '../../../test/render-app';
import { sessionFor } from '../../../test/session';

import { routes } from '@/app/router';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';

// Profile editing (PP1.3-S13, PRF-01, PRF-06, D-269): each section saves only its own fields,
// errors from the shared schema or the server show in words, and visibility saves at once.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
vi.setConfig({ testTimeout: 20_000 });
const SLOW = { timeout: 15_000 };

const ME = '0190a000-0000-7000-8000-0000000000bb';
const PROFILE: Profile = {
  userId: ME,
  displayName: 'Hanna Girma',
  headline: 'Builds irrigation sensors',
  bio: 'Engineer from Hawassa.',
  statusLine: 'Looking for a pilot farm',
  countryCode: 'ET',
  city: 'Hawassa',
  avatarUrl: null,
  tags: { role: ['founder'], interest: [], sector: ['agritech'], lookingFor: [], canHelpWith: [] },
  languages: [{ code: 'am', proficiency: 'native' }],
  skills: ['Embedded systems'],
  links: [],
  experiences: [],
  educations: [],
  publications: [],
  projects: [],
  visibility: 'members',
  onboardingCompleted: true,
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const failure = (status: number, code: string, fieldErrors?: Record<string, string[]>) =>
  json(status, {
    error: { code, message: 'x', requestId: 'r', ...(fieldErrors && { details: { fieldErrors } }) },
  });

/** Opens /profile/edit; `patch` answers each PATCH /me/profile with its body. */
function open(
  patch: (body: Record<string, unknown>) => Response = (body) =>
    json(200, { data: { ...PROFILE, ...body } }),
) {
  const sent: Record<string, unknown>[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.endsWith('/auth/session')) {
      const session = sessionFor('member');
      return json(200, { data: { ...session, user: session.user && { ...session.user, id: ME } } });
    }
    if (url.endsWith('/me/profile') && init?.method === 'PATCH') {
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      sent.push(body);
      return patch(body);
    }
    if (url.endsWith('/me/profile')) return json(200, { data: PROFILE });
    return failure(404, 'ROUTE_NOT_FOUND');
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
  return { sent };
}

const ready = () => screen.findByRole('heading', { level: 1, name: 'Edit profile' }, SLOW);
const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const saveButtons = () => screen.getAllByRole('button', { name: 'Save changes' });

describe('edit profile: basics', () => {
  it('shows the saved values and sends only the basics, empty text as null', async () => {
    const { sent } = open();
    await ready();
    expect(field('Name').value).toBe('Hanna Girma');
    expect(screen.getByText('22 of 2000 characters')).toBeTruthy();
    type('Headline', 'Soil sensors for smallholders');
    type('Status line', '');
    fireEvent.click(saveButtons()[0]!);
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual({
      displayName: 'Hanna Girma',
      headline: 'Soil sensors for smallholders',
      bio: 'Engineer from Hawassa.',
      statusLine: null,
      countryCode: 'ET',
      city: 'Hawassa',
    });
  });

  it('an empty name is caught before sending', async () => {
    const { sent } = open();
    await ready();
    type('Name', ' ');
    fireEvent.click(saveButtons()[0]!);
    expect(await screen.findByText('Fill in this field.')).toBeTruthy();
    expect(sent).toHaveLength(0);
  });

  it('a server field error shows at the field and keeps the values', async () => {
    open(() => failure(422, 'VALIDATION_FAILED', { headline: ['TOO_LONG'] }));
    await ready();
    type('Headline', 'Something else');
    fireEvent.click(saveButtons()[0]!);
    expect(await screen.findByText('This is too long.')).toBeTruthy();
    expect(field('Headline').value).toBe('Something else');
  });
});

describe('edit profile: about', () => {
  it('checks links first, then saves pickers and links together', async () => {
    const { sent } = open();
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Add link' }));
    type('Link name', 'Website');
    type('Web address', 'example.com');
    fireEvent.click(saveButtons()[1]!);
    expect(
      await screen.findAllByText('Enter a web address that starts with http:// or https://.'),
    ).toHaveLength(1);
    expect(sent).toHaveLength(0);

    type('Web address', 'https://example.com');
    fireEvent.click(screen.getByRole('button', { name: 'Investor' }));
    fireEvent.click(saveButtons()[1]!);
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual({
      links: [{ label: 'Website', url: 'https://example.com' }],
      tags: {
        role: ['founder', 'investor'],
        interest: [],
        sector: ['agritech'],
        lookingFor: [],
        canHelpWith: [],
      },
      languages: [{ code: 'am', proficiency: 'native' }],
      skills: ['Embedded systems'],
    });
  });

  it('a server limit error is shown in words', async () => {
    open(() => failure(422, 'VALIDATION_FAILED', { skills: ['limit:skills:30'] }));
    await ready();
    fireEvent.click(saveButtons()[1]!);
    expect(await screen.findByText('You can add up to 30.')).toBeTruthy();
  });

  it('removes a link by its own button', async () => {
    open();
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Add link' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove link 1' }));
    expect(screen.queryByLabelText('Link name')).toBeNull();
  });
});

describe('edit profile: visibility', () => {
  it('saves a change at once', async () => {
    const { sent } = open();
    await ready();
    fireEvent.click(screen.getByRole('radio', { name: 'Public' }));
    await waitFor(() => expect(sent).toEqual([{ visibility: 'public' }]));
  });

  it('puts the previous choice back when saving fails', async () => {
    open(() => failure(500, 'INTERNAL_ERROR'));
    await ready();
    fireEvent.click(screen.getByRole('radio', { name: 'Public' }));
    expect(await screen.findByText(/Something went wrong/)).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Members only' }).getAttribute('aria-checked')).toBe(
      'true',
    );
  });
});
