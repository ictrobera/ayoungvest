import {
  MODERATION_ACTIONS,
  type ModerationAction,
  type ModerationQueue,
} from '@ayoungvest/shared';
import { describe, expect, it } from 'vitest';

import { appealReviewDue, canAppeal, canReview, isAppealable } from './appeal-rules.js';
import { activeKey, reasonGroupOf } from './case.js';
import { EFFECTS, reverseEffect } from './effects.js';
import { canAct, type ActRequest } from './hierarchy.js';
import { canReport } from './report.js';
import { highestRole } from './roles.js';
import { routeCase } from './routing.js';
import { NOT_URGENT, urgencyAfterReport } from './urgency.js';
import {
  countingWarnings,
  historyByGroup,
  suggestSuspension,
  type PastAction,
} from './warnings.js';

// The moderation rules (PP1.11-S01b; plan P1.11 T2; D-f, D-g, D-e, D-447, D-449).

const at = (iso: string) => new Date(iso);

describe('highest role (D-449 answer 7)', () => {
  it('counts the highest of several roles; no staff role is a member', () => {
    expect(highestRole(['curator', 'admin'])).toBe('admin');
    expect(highestRole(['member', 'moderator'])).toBe('moderator');
    expect(highestRole(['curator'])).toBe('curator');
    expect(highestRole([])).toBe('member');
  });
});

describe('routing', () => {
  it('opportunities → curation, even without an owner (A-3)', () => {
    expect(routeCase('opportunity', null)).toBe('curation');
  });

  it('items owned by a moderator or admin → the admin queue; others → moderation', () => {
    expect(routeCase('post', ['member', 'moderator'])).toBe('admin');
    expect(routeCase('comment', ['admin'])).toBe('admin');
    expect(routeCase('connection_request_note', ['moderator'])).toBe('admin'); // the note's author
    expect(routeCase('profile', ['curator'])).toBe('moderation');
    expect(routeCase('project', ['member'])).toBe('moderation');
    expect(routeCase('project_update', null)).toBe('moderation');
  });
});

describe('urgency (D-449 answer 1; PP1.13-S03a, D-574)', () => {
  const SCAM = ['scam_fraud'] as const;

  it('a scam report makes the case urgent, with the target from that report', () => {
    const later = at('2026-11-27T10:00:00Z');
    expect(urgencyAfterReport(NOT_URGENT, 'scam_fraud', later, 24, SCAM)).toEqual({
      urgent: true,
      reviewDueAt: at('2026-11-28T10:00:00Z'),
    });
  });

  it('other reasons leave it as it is; a second scam report keeps the first target', () => {
    expect(urgencyAfterReport(NOT_URGENT, 'spam', at('2026-11-27T10:00:00Z'), 24, SCAM)).toBe(
      NOT_URGENT,
    );
    const urgent = { urgent: true, reviewDueAt: at('2026-11-28T10:00:00Z') };
    expect(urgencyAfterReport(urgent, 'scam_fraud', at('2026-11-27T20:00:00Z'), 24, SCAM)).toBe(
      urgent,
    );
  });

  it('a reason added to the urgent reasons setting makes the case urgent too', () => {
    const reasons = ['scam_fraud', 'harassment'] as const;
    expect(
      urgencyAfterReport(NOT_URGENT, 'harassment', at('2026-11-27T10:00:00Z'), 24, reasons),
    ).toEqual({ urgent: true, reviewDueAt: at('2026-11-28T10:00:00Z') });
  });
});

describe('effects and reversals', () => {
  it('has an effect for every action', () => {
    for (const action of MODERATION_ACTIONS) expect(EFFECTS[action]).toBeDefined();
    expect(EFFECTS.remove_content).toEqual({ kind: 'content', status: 'removed' });
    expect(EFFECTS.ban_user).toEqual({ kind: 'account', status: 'banned' });
  });

  it('overturning restores content and accounts and stops a warning counting', () => {
    expect(reverseEffect('hide_content')).toEqual({ kind: 'content', status: 'visible' });
    expect(reverseEffect('remove_content')).toEqual({ kind: 'content', status: 'visible' });
    expect(reverseEffect('suspend_user')).toEqual({ kind: 'account', status: 'active' });
    expect(reverseEffect('ban_user')).toEqual({ kind: 'account', status: 'active' });
    expect(reverseEffect('warn_user')).toEqual({ kind: 'notice' });
  });

  it('only appealable actions have a reversal', () => {
    for (const action of MODERATION_ACTIONS) {
      expect(reverseEffect(action) !== null).toBe(isAppealable(action));
    }
  });
});

describe('hierarchy (D-f, D-449 answers 2 and 3)', () => {
  const act = (
    actorRoles: string[],
    subjectRoles: string[] | null,
    action: ModerationAction = 'warn_user',
    queue: ModerationQueue | null = 'moderation',
  ) =>
    canAct({
      actorId: 'actor',
      actorRoles,
      action,
      queue,
      subject: subjectRoles ? { id: 'subject', roles: subjectRoles } : null,
    } satisfies ActRequest);

  it('the matrix: who acts on whom (direct account actions)', () => {
    const roles = ['member', 'curator', 'moderator', 'admin'] as const;
    const allowed: Record<string, readonly string[]> = {
      member: [],
      curator: [],
      moderator: ['member', 'curator'],
      admin: ['member', 'curator', 'moderator', 'admin'],
    };
    for (const actor of roles) {
      for (const subject of roles) {
        const ok = act([actor], [subject], 'suspend_user', null).ok;
        expect(ok, `${actor} on ${subject}`).toBe(allowed[actor]!.includes(subject));
      }
    }
  });

  it('nobody acts on themselves, admins included', () => {
    const self = canAct({
      actorId: 'a1',
      actorRoles: ['admin'],
      action: 'hide_content',
      queue: 'admin',
      subject: { id: 'a1', roles: ['admin'] },
    });
    expect(self).toEqual({ ok: false, reason: 'SELF' });
  });

  it('the admin queue is for admins only', () => {
    expect(act(['moderator'], ['moderator'], 'hide_content', 'admin')).toEqual({
      ok: false,
      reason: 'QUEUE',
    });
    expect(act(['admin'], ['moderator'], 'hide_content', 'admin').ok).toBe(true);
  });

  it('curation: curators and admins dismiss, hide and restore; nothing else; no moderators', () => {
    for (const action of ['dismiss', 'hide_content', 'restore_content'] as const) {
      expect(act(['curator'], null, action, 'curation').ok).toBe(true);
      expect(act(['admin'], null, action, 'curation').ok).toBe(true);
    }
    expect(act(['curator'], null, 'remove_content', 'curation')).toEqual({
      ok: false,
      reason: 'ACTION_NOT_IN_QUEUE',
    });
    expect(act(['curator'], ['member'], 'warn_user', 'curation').ok).toBe(false);
    expect(act(['moderator'], null, 'dismiss', 'curation')).toEqual({ ok: false, reason: 'QUEUE' });
  });

  it('curators cannot work the moderation queue; account actions need a subject', () => {
    expect(act(['curator'], ['member'], 'hide_content', 'moderation')).toEqual({
      ok: false,
      reason: 'QUEUE',
    });
    expect(act(['moderator'], null, 'ban_user')).toEqual({ ok: false, reason: 'NO_SUBJECT' });
    expect(act(['moderator'], null, 'dismiss').ok).toBe(true);
  });

  it('a person with several roles acts as their highest', () => {
    expect(act(['curator', 'admin'], ['moderator'], 'warn_user', null).ok).toBe(true);
    expect(act(['moderator'], ['member', 'admin'], 'warn_user', null).ok).toBe(false);
  });
});

describe('warnings (D-g, D-449 answer 4)', () => {
  const now = at('2026-11-25T12:00:00Z');
  const past = (
    action: ModerationAction,
    iso: string,
    reversed = false,
    reasonCategory: string | null = 'spam_scams',
  ): PastAction => ({ action, createdAt: at(iso), reversed, reasonCategory });
  const history = [
    past('warn_user', '2026-11-01T00:00:00Z'),
    past('warn_user', '2026-06-01T00:00:00Z', false, 'abuse'),
    past('warn_user', '2026-03-01T00:00:00Z', true), // overturned
    past('warn_user', '2025-11-20T00:00:00Z'), // outside 12 months
    past('suspend_user', '2026-10-01T00:00:00Z'),
    past('hide_content', '2026-09-01T00:00:00Z', false, null),
  ];

  it('counts warnings in the window only, without overturned ones', () => {
    expect(countingWarnings(history, now, 12)).toBe(2);
    expect(countingWarnings(history, now, 24)).toBe(3);
  });

  it('suggests a suspension at the threshold', () => {
    expect(suggestSuspension(2, 3)).toBe(false);
    expect(suggestSuspension(3, 3)).toBe(true);
  });

  it('groups every action in the window by reason group, newest first', () => {
    const groups = historyByGroup(history, now, 12);
    expect([...groups.keys()].sort()).toEqual(['abuse', 'other', 'spam_scams']);
    expect(groups.get('spam_scams')!.map((a) => a.action)).toEqual([
      'warn_user',
      'suspend_user',
      'warn_user',
    ]);
  });
});

describe('appeals (D-e, D-449 answers 5 and 6)', () => {
  const base = {
    action: 'suspend_user' as ModerationAction,
    actionAt: at('2026-11-01T00:00:00Z'),
    subjectUserId: 'u1',
    appellantId: 'u1',
    alreadyAppealed: false,
    reversed: false,
    now: at('2026-11-25T00:00:00Z'),
    windowDays: 30,
  };

  it('one appeal per action, by the person affected, within the window', () => {
    expect(canAppeal(base)).toEqual({ ok: true });
    expect(canAppeal({ ...base, alreadyAppealed: true })).toEqual({
      ok: false,
      reason: 'ALREADY_APPEALED',
    });
    expect(canAppeal({ ...base, appellantId: 'u2' })).toEqual({ ok: false, reason: 'NOT_YOURS' });
    expect(canAppeal({ ...base, now: at('2026-12-01T00:00:01Z') })).toEqual({
      ok: false,
      reason: 'WINDOW_CLOSED',
    });
    expect(canAppeal({ ...base, reversed: true })).toEqual({ ok: false, reason: 'REVERSED' });
  });

  it('a suspension that has already ended can still be appealed in the window', () => {
    expect(canAppeal({ ...base, now: at('2026-11-30T00:00:00Z') }).ok).toBe(true);
  });

  it('only hide, remove, warn, suspend and ban can be appealed', () => {
    expect(MODERATION_ACTIONS.filter(isAppealable)).toEqual([
      'hide_content',
      'remove_content',
      'warn_user',
      'suspend_user',
      'ban_user',
    ]);
    expect(canAppeal({ ...base, action: 'dismiss' })).toEqual({
      ok: false,
      reason: 'NOT_APPEALABLE',
    });
  });

  it('the review target is 7 days (config) from the appeal', () => {
    expect(appealReviewDue(at('2026-11-25T00:00:00Z'), 7)).toEqual(at('2026-12-02T00:00:00Z'));
  });

  describe('who decides', () => {
    const mod = { id: 'm1', roles: ['moderator'] };
    const mod2 = { id: 'm2', roles: ['moderator'] };
    const admin = { id: 'a1', roles: ['admin'] };
    const admin2 = { id: 'a2', roles: ['admin'] };
    const review = (
      reviewer: { id: string; roles: string[] },
      actor: { id: string; roles: string[] },
      staff: { id: string; roles: string[] }[],
      appellantId = 'u1',
    ) =>
      canReview({
        reviewer,
        actorId: actor.id,
        actorRole: highestRole(actor.roles),
        appellantId,
        staff,
      });

    it("a moderator's action: another moderator or an admin, never the actor", () => {
      expect(review(mod2, mod, [mod, mod2, admin])).toEqual({ ok: true, selfReview: false });
      expect(review(admin, mod, [mod, mod2, admin])).toEqual({ ok: true, selfReview: false });
      expect(review(mod, mod, [mod, mod2, admin])).toEqual({ ok: false });
    });

    it("an admin's action: another admin only", () => {
      expect(review(admin2, admin, [admin, admin2, mod])).toEqual({ ok: true, selfReview: false });
      expect(review(mod, admin, [admin, admin2, mod])).toEqual({ ok: false });
    });

    it('nobody else eligible → an admin decides their own as a self-review; a moderator never (D-491)', () => {
      expect(review(admin, admin, [admin, mod])).toEqual({ ok: true, selfReview: true });
      expect(review(mod, mod, [mod])).toEqual({ ok: false });
    });

    it('nobody decides their own appeal', () => {
      expect(review(mod2, admin, [admin, mod2], 'm2')).toEqual({ ok: false });
      expect(review(admin2, admin, [admin, admin2], 'a2')).toEqual({ ok: false });
    });
  });
});

describe('reports and cases (D-b)', () => {
  const report = {
    targetType: 'post' as const,
    reporterId: 'r1',
    ownerId: 'o1',
    alreadyReported: false,
    reportsInLastDay: 0,
    dailyLimit: 10,
  };

  it('one per person and item, within the daily limit, never one’s own item', () => {
    expect(canReport(report)).toEqual({ ok: true });
    expect(canReport({ ...report, alreadyReported: true })).toEqual({
      ok: false,
      reason: 'ALREADY_REPORTED',
    });
    expect(canReport({ ...report, reportsInLastDay: 9 }).ok).toBe(true);
    expect(canReport({ ...report, reportsInLastDay: 10 })).toEqual({
      ok: false,
      reason: 'DAILY_LIMIT',
    });
    expect(canReport({ ...report, ownerId: 'r1' })).toEqual({ ok: false, reason: 'OWN_ITEM' });
  });

  it('messages and organizations are refused until P2.3 and P2.8', () => {
    expect(canReport({ ...report, targetType: 'message' })).toEqual({
      ok: false,
      reason: 'NOT_REPORTABLE_YET',
    });
    expect(canReport({ ...report, targetType: 'organization' }).ok).toBe(false);
  });

  it('one active key per item; actions keep the exact reason and its group', () => {
    expect(activeKey('post', 'p1')).toBe('post:p1');
    expect(reasonGroupOf('harassment')).toBe('abuse');
    expect(reasonGroupOf('ip_concern')).toBe('rights');
  });
});
