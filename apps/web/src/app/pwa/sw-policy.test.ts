import { afterEach, describe, expect, it, vi } from 'vitest';

import { serviceWorkerAllowed } from './sw-policy';

afterEach(() => {
  vi.unstubAllEnvs();
  window.history.replaceState(null, '', '/');
});

describe('serviceWorkerAllowed (PM0.3-S09, D-205)', () => {
  it('allows production builds', () => {
    vi.stubEnv('MODE', 'production');
    expect(serviceWorkerAllowed()).toBe(true);
  });

  it('allows test builds only when the test asks with ?sw', () => {
    vi.stubEnv('MODE', 'test');
    expect(serviceWorkerAllowed()).toBe(false);
    window.history.replaceState(null, '', '/?sw=1');
    expect(serviceWorkerAllowed()).toBe(true);
  });

  it('never allows dev builds', () => {
    vi.stubEnv('MODE', 'development');
    window.history.replaceState(null, '', '/?sw=1');
    expect(serviceWorkerAllowed()).toBe(false);
  });
});
