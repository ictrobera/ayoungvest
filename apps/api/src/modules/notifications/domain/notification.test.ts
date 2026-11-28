import { NOTIFICATION_TYPES } from '@ayoungvest/shared';
import { describe, expect, it } from 'vitest';

import { NOTIFICATION_RULES, notificationKey, typesInRetention } from './notification-types.js';
import { checkCommand, groupKey, isSelfAction, NotificationRuleError } from './notification.js';

// PP1.4-S01: the type registry, self-suppression, group keys and the IDs-only rule (A-8).

describe('notification types', () => {
  it('every type has rules and a translation key', () => {
    for (const type of NOTIFICATION_TYPES) {
      expect(NOTIFICATION_RULES[type]).toBeDefined();
      expect(notificationKey(type)).toBe(`notifications:types.${type}`);
    }
  });

  it('only likes group; moderation notices are urgent and kept longer', () => {
    expect(NOTIFICATION_TYPES.filter((t) => NOTIFICATION_RULES[t].groupByTarget)).toEqual([
      'like.created',
    ]);
    expect(typesInRetention('moderation')).toEqual([
      'moderation.content_removed',
      'moderation.account_restricted',
      'moderation.warning',
      'moderation.content_hidden',
      'moderation.content_auto_hidden',
      'moderation.appeal_upheld',
      'moderation.appeal_overturned',
    ]);
    expect(typesInRetention('moderation').every((t) => NOTIFICATION_RULES[t].urgent)).toBe(true);
  });
});

describe('notification commands', () => {
  const like = { type: 'like.created' as const, recipientId: 'u1' };

  it('self-actions never notify', () => {
    expect(isSelfAction({ actorId: 'u1', recipientId: 'u1' })).toBe(true);
    expect(isSelfAction({ actorId: 'u2', recipientId: 'u1' })).toBe(false);
    expect(isSelfAction({ actorId: null, recipientId: 'u1' })).toBe(false);
  });

  it('groups likes by target only', () => {
    expect(groupKey('like.created', { type: 'post', id: 'p1' })).toBe('like.created:post:p1');
    expect(groupKey('comment.created', { type: 'post', id: 'p1' })).toBeNull();
    expect(() => groupKey('like.created', null)).toThrow(NotificationRuleError);
  });

  it('stores codes and IDs only, never free text (A-8)', () => {
    expect(() =>
      checkCommand({
        kind: 'notify',
        type: 'moderation.content_removed',
        recipientId: 'u1',
        data: { reasonCode: 'spam', appealId: '0190a000-0000-7000-8000-000000000001' },
      }),
    ).not.toThrow();
    expect(() =>
      checkCommand({ kind: 'notify', ...like, data: { excerpt: 'Great post' } }),
    ).toThrow(NotificationRuleError);
    expect(() =>
      checkCommand({
        kind: 'notify',
        type: 'moderation.warning',
        recipientId: 'u1',
        data: { reasonCode: 'Please stop posting this' },
      }),
    ).toThrow(NotificationRuleError);
    expect(() =>
      checkCommand({ kind: 'notify', type: 'unknown' as never, recipientId: 'u1' }),
    ).toThrow(NotificationRuleError);
  });
});
