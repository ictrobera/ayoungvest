import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchSession, VISITOR } from './useSession';

// The real session (PP1.1-S10, D-244): GET /api/v1/auth/session; no dev override remains.
afterEach(() => {
  vi.unstubAllGlobals();
});

const reply = (body: unknown) =>
  vi.fn(
    async () =>
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
  );

describe('fetchSession (PP1.1-S10)', () => {
  it('asks the API and returns the visitor answer as is', async () => {
    const fetchMock = reply({ data: VISITOR });
    vi.stubGlobal('fetch', fetchMock);
    expect(await fetchSession()).toEqual(VISITOR);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/auth/session',
      expect.objectContaining({ method: 'GET', credentials: 'include' }),
    );
  });

  it('returns the signed-in user and CSRF token', async () => {
    const user = {
      id: 'u1',
      email: 'a@example.com',
      displayName: 'Abebe',
      emailVerified: true,
      roles: ['member'],
      status: 'active',
      locale: 'en',
      calendar: 'gregorian',
    };
    vi.stubGlobal('fetch', reply({ data: { user, csrfToken: 'c' } }));
    expect(await fetchSession()).toEqual({ user, csrfToken: 'c' });
  });
});
