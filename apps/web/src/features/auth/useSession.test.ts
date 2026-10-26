import { afterEach, describe, expect, it, vi } from 'vitest';

import { DEV_SESSION_KEY } from './dev-session';
import { fetchSession, VISITOR } from './useSession';

afterEach(() => {
  vi.unstubAllEnvs();
  window.localStorage.clear();
});

describe('fetchSession (PM0.3-S06, A-3/D-199)', () => {
  it('is a visitor by default', async () => {
    vi.stubEnv('VITE_DEV_SESSION', '');
    expect(await fetchSession()).toEqual(VISITOR);
  });

  it('dev/test builds: the stored override gives a fake member or admin', async () => {
    window.localStorage.setItem(DEV_SESSION_KEY, 'member');
    const member = await fetchSession();
    expect(member.user).toMatchObject({ roles: [], locale: 'en', emailVerified: true });

    window.localStorage.setItem(DEV_SESSION_KEY, 'admin');
    expect((await fetchSession()).user?.roles).toEqual(['admin']);
  });

  it('dev/test builds: VITE_DEV_SESSION applies when nothing is stored; junk is ignored', async () => {
    vi.stubEnv('VITE_DEV_SESSION', 'admin');
    expect((await fetchSession()).user?.roles).toEqual(['admin']);
    window.localStorage.setItem(DEV_SESSION_KEY, 'superuser');
    expect(await fetchSession()).toEqual(VISITOR);
    window.localStorage.setItem(DEV_SESSION_KEY, 'visitor');
    expect(await fetchSession()).toEqual(VISITOR);
  });

  it('production mode: always a visitor, even with the override set', async () => {
    vi.stubEnv('MODE', 'production');
    vi.stubEnv('VITE_DEV_SESSION', 'admin');
    window.localStorage.setItem(DEV_SESSION_KEY, 'admin');
    expect(await fetchSession()).toEqual(VISITOR);
  });
});
