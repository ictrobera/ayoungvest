import { describe, expect, it } from 'vitest';

import { view, type Permission, type ViewerContext } from './project.policy.js';
import {
  activeKey,
  cooldownUntil,
  expiresAt,
  historyEnded,
  isOpen,
  reminderDue,
  shownStatus,
  type TeamItemRules,
} from './team-items.js';
import {
  canReceiveOwnership,
  capReached,
  joinState,
  team,
  teamCap,
  teammateDisplay,
  type JoinFacts,
} from './team.policy.js';

// PP1.7-S01 (PRJ-06, PRJ-10–12, PRF-03, D-b–D-i, A-2): the team rules.

type Who = 'owner' | 'admin' | 'editor' | 'member' | 'outsider';
const WHO: readonly Who[] = ['owner', 'admin', 'editor', 'member', 'outsider'];
const perm = (who: Who): Permission | null => (who === 'outsider' ? null : who);
const yes = (...who: Who[]) => Object.fromEntries(WHO.map((w) => [w, who.includes(w)]));
const run = (f: (p: Permission | null) => boolean) =>
  Object.fromEntries(WHO.map((w) => [w, f(perm(w))]));

describe('[PRJ-10, PRJ-12, D-f] the team matrix', () => {
  it('join requests and the accepting switch: owner and admins', () => {
    expect(run(team.decideJoin)).toEqual(yes('owner', 'admin'));
    expect(run(team.viewJoinRequests)).toEqual(yes('owner', 'admin'));
    expect(run(team.toggleAccepting)).toEqual(yes('owner', 'admin'));
  });

  it('inviting: only the owner invites admins; admins invite editors and members', () => {
    expect(run((p) => team.invite(p, 'admin'))).toEqual(yes('owner'));
    expect(run((p) => team.invite(p, 'editor'))).toEqual(yes('owner', 'admin'));
    expect(run((p) => team.invite(p, 'member'))).toEqual(yes('owner', 'admin'));
    expect(run((p) => team.invite(p, 'owner'))).toEqual(yes());
    expect(run((p) => team.revokeInvite(p, 'admin'))).toEqual(yes('owner'));
    expect(run((p) => team.revokeInvite(p, 'member'))).toEqual(yes('owner', 'admin'));
  });

  it('changing permission: an admin cannot grant, change or remove admin; nobody touches the owner', () => {
    const all: Permission[] = ['owner', 'admin', 'editor', 'member'];
    for (const target of all) {
      for (const to of all) {
        const got = run((p) => team.changePermission(p, target, to));
        const owner = target !== 'owner' && to !== 'owner' && target !== to;
        const admin = owner && target !== 'admin' && to !== 'admin';
        expect([target, to, got]).toEqual([
          target,
          to,
          { owner, admin, editor: false, member: false, outsider: false },
        ]);
      }
    }
  });

  it('removing: the owner removes anyone else; admins remove editors and members; nobody removes the owner', () => {
    expect(run((p) => team.removeMember(p, 'owner'))).toEqual(yes());
    expect(run((p) => team.removeMember(p, 'admin'))).toEqual(yes('owner'));
    expect(run((p) => team.removeMember(p, 'editor'))).toEqual(yes('owner', 'admin'));
    expect(run((p) => team.removeMember(p, 'member'))).toEqual(yes('owner', 'admin'));
  });

  it('leaving, stepping down and contributions; the owner transfers first', () => {
    expect(run(team.leave)).toEqual(yes('admin', 'editor', 'member'));
    expect(run(team.stepDown)).toEqual(yes('admin'));
    expect(run(team.editOwnContribution)).toEqual(yes('owner', 'admin', 'editor', 'member'));
  });

  it('[D-c] ownership offers: the owner alone, to a verified, active teammate', () => {
    expect(run(team.offerOwnership)).toEqual(yes('owner'));
    expect(run(team.cancelOffer)).toEqual(yes('owner'));
    const ok = { permission: 'editor' as const, emailVerified: true, active: true };
    expect(canReceiveOwnership(ok)).toBe(true);
    expect(canReceiveOwnership({ ...ok, permission: 'admin' })).toBe(true);
    expect(canReceiveOwnership({ ...ok, permission: 'owner' })).toBe(false);
    expect(canReceiveOwnership({ ...ok, permission: null })).toBe(false);
    expect(canReceiveOwnership({ ...ok, emailVerified: false })).toBe(false);
    expect(canReceiveOwnership({ ...ok, active: false })).toBe(false);
  });
});

describe('[D-h] the team cap', () => {
  it('50 by default, or the platform admin override', () => {
    expect(teamCap({ teamCapOverride: null }, 50)).toBe(50);
    expect(teamCap({ teamCapOverride: 80 }, 50)).toBe(80);
  });

  it('members and pending invitations count; join requests do not', () => {
    expect(capReached({ members: 49, pendingInvitations: 0 }, 50)).toBe(false);
    expect(capReached({ members: 48, pendingInvitations: 2 }, 50)).toBe(true);
    expect(capReached({ members: 50, pendingInvitations: 0 }, 50)).toBe(true);
  });
});

describe('[PRJ-10, A-9] who may ask to join', () => {
  const base: JoinFacts = {
    membership: null,
    visible: true,
    accepting: true,
    blockedWithOwner: false,
    pendingRequestId: null,
    cooldownUntil: null,
    teamFull: false,
  };
  it('one state, in the order the button explains it', () => {
    expect(joinState(base)).toBe('can_request');
    expect(joinState({ ...base, teamFull: true })).toBe('team_full');
    expect(joinState({ ...base, accepting: false, teamFull: true })).toBe('not_accepting');
    expect(joinState({ ...base, cooldownUntil: new Date(), accepting: false })).toBe('cooldown');
    expect(joinState({ ...base, pendingRequestId: 'r1', cooldownUntil: new Date() })).toBe(
      'pending',
    );
    expect(joinState({ ...base, membership: 'member', visible: false })).toBe('member');
  });

  it('[TRS-02] a hidden project or a block with the owner looks unavailable, like a missing one', () => {
    expect(joinState({ ...base, visible: false })).toBe('unavailable');
    expect(joinState({ ...base, blockedWithOwner: true, pendingRequestId: 'r1' })).toBe(
      'unavailable',
    );
  });
});

describe('[D-d, R-2] how a blocked teammate is shown', () => {
  const blocked = new Set(['u2', 'u1']);
  it('"A team member" or "the project owner" when either blocks the other; full otherwise', () => {
    expect(teammateDisplay('me', { userId: 'u2', permission: 'editor' }, blocked)).toBe(
      'a_team_member',
    );
    expect(teammateDisplay('me', { userId: 'u1', permission: 'owner' }, blocked)).toBe(
      'the_project_owner',
    );
    expect(teammateDisplay('me', { userId: 'u3', permission: 'admin' }, blocked)).toBe('full');
    expect(teammateDisplay('u2', { userId: 'u2', permission: 'editor' }, blocked)).toBe('full');
    expect(teammateDisplay(null, { userId: 'u2', permission: 'editor' }, blocked)).toBe('full');
  });
});

describe('[D-e, D-b, A-2] requests, invitations and offers over time', () => {
  const rules: TeamItemRules = {
    joinExpiryDays: 30,
    invitationExpiryDays: 30,
    offerExpiryDays: 14,
    declineCooldownDays: 30,
    reminderDays: 3,
    historyDays: 90,
  };
  const day = (n: number) => new Date(Date.UTC(2026, 10, 1) + n * 86_400_000);
  const pending = { status: 'pending', createdAt: day(0) };

  it('pending until it expires; then shown as "expired" and no longer open', () => {
    expect(expiresAt('join', pending, rules)).toEqual(day(30));
    expect(expiresAt('offer', pending, rules)).toEqual(day(14));
    expect(isOpen('join', pending, day(29), rules)).toBe(true);
    expect(isOpen('join', pending, day(30), rules)).toBe(false);
    expect(isOpen('offer', pending, day(14), rules)).toBe(false);
    expect(shownStatus('invitation', pending, day(31), rules)).toBe('expired');
    expect(shownStatus('invitation', pending, day(1), rules)).toBe('pending');
    expect(shownStatus('join', { ...pending, status: 'declined' }, day(31), rules)).toBe(
      'declined',
    );
    expect(isOpen('join', { ...pending, status: 'accepted' }, day(1), rules)).toBe(false);
  });

  it('one key per person and project; one offer per project', () => {
    expect(activeKey('p1', 'u1')).toBe('p1:u1');
    expect(activeKey('p1')).toBe('p1');
  });

  it('[D-b] a decline starts a 30-day wait; expiry and withdrawal start none', () => {
    const declined = { status: 'declined', respondedAt: day(5) };
    expect(cooldownUntil([declined], day(6), rules)).toEqual(day(35));
    expect(cooldownUntil([declined], day(35), rules)).toBeNull();
    expect(
      cooldownUntil(
        [
          { status: 'withdrawn', respondedAt: day(5) },
          { status: 'pending', respondedAt: null },
        ],
        day(6),
        rules,
      ),
    ).toBeNull();
    const later = { status: 'declined', respondedAt: day(10) };
    expect(cooldownUntil([declined, later], day(11), rules)).toEqual(day(40));
  });

  it('[D-e] the owner is reminded once, 3 days before a request expires', () => {
    const r = { ...pending, reminderSentAt: null };
    expect(reminderDue(r, day(26), rules)).toBe(false);
    expect(reminderDue(r, day(27), rules)).toBe(true);
    expect(reminderDue({ ...r, reminderSentAt: day(27) }, day(28), rules)).toBe(false);
    expect(reminderDue(r, day(30), rules)).toBe(false);
  });

  it('[D-e] answered or expired items stay listed for 90 days', () => {
    const answered = { status: 'declined', createdAt: day(0), respondedAt: day(2) };
    expect(historyEnded('join', answered, day(91), rules)).toBe(false);
    expect(historyEnded('join', answered, day(92), rules)).toBe(true);
    const expired = { ...pending, respondedAt: null };
    expect(historyEnded('join', expired, day(119), rules)).toBe(false);
    expect(historyEnded('join', expired, day(120), rules)).toBe(true);
    expect(historyEnded('join', expired, day(10), rules)).toBe(false);
  });
});

describe('[PRJ-06] who sees what, with every team role and invitees (P1.6 table re-run)', () => {
  const ctx = (over: Partial<ViewerContext>): ViewerContext => ({
    signedIn: true,
    membership: null,
    hasInvite: false,
    blocked: false,
    ...over,
  });
  const project = (
    visibility: 'invited' | 'private' | 'members' | 'public_summary',
    status = 'published',
  ) => ({
    status: status as 'published' | 'draft' | 'archived',
    visibility,
    deleted: false,
    moderation: 'visible' as const,
  });
  it('every team role sees everything, drafts and archived included', () => {
    for (const membership of ['owner', 'admin', 'editor', 'member'] as const) {
      for (const status of ['draft', 'published', 'archived']) {
        for (const v of ['invited', 'private', 'members', 'public_summary'] as const) {
          expect(view(project(v, status), ctx({ membership }))).toBe('full');
        }
      }
    }
  });
  it('an invitee sees an "Invited people" project, not a private one or a draft', () => {
    expect(view(project('invited'), ctx({ hasInvite: true }))).toBe('full');
    expect(view(project('private'), ctx({ hasInvite: true }))).toBe('private');
    expect(view(project('invited', 'draft'), ctx({ hasInvite: true }))).toBe('none');
    expect(view(project('invited'), ctx({ hasInvite: true, blocked: true }))).toBe('none');
    expect(view(project('invited'), ctx({ hasInvite: true, signedIn: false }))).toBe('none');
  });
});
