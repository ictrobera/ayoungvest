import { NOTIFICATION_TYPES, type NotificationItem as Item } from '@ayoungvest/shared';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import notifications from '../../../../../packages/shared/locales/en/notifications.json';
import { renderApp, setupAppTest } from '../../test/render-app';

import { NotificationBell } from './components/NotificationBell';
import { NotificationItem } from './components/NotificationItem';

// Notifications in the web app (PP1.4-S03, NOT-01, D-b, A-3): a text for every type, grouped
// likes, "Someone", removed content, and the bell badge.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const person = (displayName: string) => ({ id: displayName, displayName, avatarUrl: null });
const base: Item = {
  id: 'n1',
  type: 'like.created',
  urgent: false,
  actors: [person('Hana'), person('Dawit')],
  actorCount: 5,
  target: { type: 'post', id: 'p1', label: 'your post', href: '/p/p1' },
  targetAvailable: true,
  targetRemoved: false,
  data: {},
  readAt: null,
  seen: false,
  createdAt: new Date().toISOString(),
  lastActivityAt: new Date().toISOString(),
};
const show = (item: Partial<Item>) => renderApp(<NotificationItem item={{ ...base, ...item }} />);

describe('notification texts', () => {
  it('every type has a text (plan test)', () => {
    for (const type of NOTIFICATION_TYPES) expect(notifications.types[type]).toBeTruthy();
  });

  it('grouped likes name two people and count the rest', () => {
    show({});
    expect(screen.getByText('Hana, Dawit and 3 others liked your post.')).toBeTruthy();
    expect(screen.getByRole('link').getAttribute('href')).toBe('/p/p1');
    expect(screen.getByText('Unread')).toBeTruthy();
  });

  it('a removed account is "Someone"; removed content is said and not a link', () => {
    show({
      type: 'comment.created',
      actors: [null],
      actorCount: 1,
      target: null,
      targetAvailable: false,
      targetRemoved: true,
    });
    expect(screen.getByText('Someone commented on this item.')).toBeTruthy();
    expect(screen.getByText('This content is no longer available.')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('moderation notices are marked important', () => {
    show({ type: 'moderation.warning', actors: [], actorCount: 0, target: null, urgent: true });
    expect(screen.getByText('Important')).toBeTruthy();
    expect(screen.getByText('You received a warning from the moderators.')).toBeTruthy();
  });
});

describe('the bell', () => {
  it('says how many are new, and shows 9+ above nine', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      const body = url.endsWith('/auth/session')
        ? { data: { user: { id: 'u1' }, csrfToken: 'c' } }
        : { data: { count: 12 } };
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    renderApp(<NotificationBell className="" />);
    const bell = await screen.findByRole('link', { name: 'Notifications, 9+ new' });
    expect(bell.textContent).toContain('9+');
  });
});
