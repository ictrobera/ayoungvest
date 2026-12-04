import { beforeEach, describe, expect, it, vi } from 'vitest';

import { analyticsAllowed } from './analytics';

import { queryClient } from '@/shared/api/query-client';

// PP1.14-S07 (D-600 Q-2): visitors are counted; members only while not processing-restricted.

const session = vi.hoisted(() => ({ value: { user: null as null | { id: string } } as unknown }));
const privacy = vi.hoisted(() => ({
  value: { processingRestricted: false } as unknown,
  fail: false,
}));

vi.mock('@/features/auth/useSession', () => ({
  fetchSession: () => Promise.resolve(session.value),
}));
vi.mock('@/features/privacy/api', () => ({
  getPrivacySettings: () =>
    privacy.fail ? Promise.reject(new Error('offline')) : Promise.resolve(privacy.value),
}));

beforeEach(() => {
  queryClient.clear();
  privacy.fail = false;
});

describe('analyticsAllowed', () => {
  it('counts a visitor', async () => {
    session.value = { user: null, csrfToken: null };
    expect(await analyticsAllowed()).toBe(true);
  });

  it('counts a member, but not one whose processing is restricted', async () => {
    session.value = { user: { id: 'u1' }, csrfToken: 't' };
    privacy.value = { processingRestricted: false };
    expect(await analyticsAllowed()).toBe(true);
    queryClient.clear();
    privacy.value = { processingRestricted: true };
    expect(await analyticsAllowed()).toBe(false);
  });

  it('sends nothing when the check fails', async () => {
    session.value = { user: { id: 'u1' }, csrfToken: 't' };
    privacy.fail = true;
    expect(await analyticsAllowed()).toBe(false);
  });
});
