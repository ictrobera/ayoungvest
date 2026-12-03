import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { metricsMaterializer } from '../../src/modules/admin/index.js';
import { registerMetricsHooks } from '../../src/modules/metrics-hooks.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.13-S02a (ADM-02; plan: "seeded data produces the expected counts per metric"; D-559, D-568):
// a fixture per metric, placed around midnight in Addis Ababa (UTC+3), then the stored rows.
const { container } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
registerMetricsHooks(container);
const materializer = metricsMaterializer({
  prisma,
  config: { REPORTING_TZ: 'Africa/Addis_Ababa', ACTIVATION_WINDOW_DAYS: 14 },
});

const D1 = '2026-12-01';
const D2 = '2026-12-02';
const at = (iso: string) => new Date(iso);
const DAY_MS = 24 * 60 * 60 * 1000;

async function member(createdAt: string, opts: { verified?: boolean; onboarded?: boolean } = {}) {
  const user = await createVerifiedUser(container, {
    verified: opts.verified ?? true,
    displayName: opts.onboarded === undefined ? null : 'Member',
  });
  await prisma.user.update({ where: { id: user.id }, data: { createdAt: at(createdAt) } });
  if (opts.onboarded) {
    await prisma.profile.update({
      where: { userId: user.id },
      data: { onboardingCompletedAt: at(createdAt), countryCode: 'ET' },
    });
  }
  return user.id;
}

async function rows() {
  const all = await prisma.metricDaily.findMany();
  const get = (day: string, metric: string, dimension = 'none', value = 'all') =>
    all.find(
      (r) =>
        r.day === day &&
        r.metric === metric &&
        r.dimension === dimension &&
        r.dimensionValue === value,
    )?.value;
  return { all, get };
}

beforeEach(async () => {
  await truncateAll(prisma);
});
afterAll(() => container.lifecycle.shutdown());

describe('[ADM-02] the daily metrics', () => {
  it('counts each metric on its reporting day, with breakdowns and exclusions', async () => {
    // Sign-ups: 00:30 and 23:59 EAT on 1 December; 00:00 EAT on 2 December is the next day.
    const u1 = await member('2026-11-30T21:30:00Z', { onboarded: true });
    await prisma.profileTag.createMany({
      data: [
        { profileId: u1, kind: 'sector', code: 'agritech' },
        { profileId: u1, kind: 'sector', code: 'fintech' },
      ],
    });
    const u2 = await member('2026-12-01T20:59:00Z', { verified: false });
    const u4 = await member('2026-12-01T10:00:00Z', { onboarded: true });
    const u3 = await member('2026-12-01T21:00:00Z', { onboarded: true });
    await prisma.userProcessingRestriction.create({
      data: {
        userId: u3,
        reason: 'objection',
        appliedBy: u1,
        appliedAt: at('2026-12-01T00:00:00Z'),
      },
    });
    const gone = await member('2026-12-01T12:00:00Z');
    await prisma.user.update({ where: { id: gone }, data: { status: 'deleted' } });

    // Activation: u1 posts within the window; u4 only after it; u3 is restricted.
    await prisma.userActivationEvent.createMany({
      data: [
        { userId: u1, action: 'post_created', occurredAt: at('2026-12-03T10:00:00Z') },
        {
          userId: u4,
          action: 'team_joined',
          occurredAt: new Date(Date.parse('2026-12-01T10:00:00Z') + 15 * DAY_MS),
        },
        { userId: u3, action: 'post_created', occurredAt: at('2026-12-02T10:00:00Z') },
      ],
    });

    // Activity days (already reporting days): u1 on 25 Nov and 1 Dec, u2 on 2 Dec, u3 restricted.
    await prisma.userActivityDay.createMany({
      data: [
        { userId: u1, day: '2026-11-25' },
        { userId: u1, day: D1 },
        { userId: u2, day: D2 },
        { userId: u3, day: D2 },
      ],
    });

    // A project published at 13:00 EAT on 1 December, in Kenya.
    await prisma.project.create({
      data: {
        id: newId(),
        ownerId: u1,
        title: 'Farm',
        summary: 'x',
        type: 'startup',
        stage: 'idea',
        primarySector: 'agritech',
        countryCode: 'KE',
        status: 'published',
        publishedAt: at('2026-12-01T10:00:00Z'),
        lastActivityAt: at('2026-12-01T10:00:00Z'),
        createdAt: at('2026-12-01T09:00:00Z'),
      },
    });

    // A connection accepted at 01:00 EAT on 2 December; one declined.
    await prisma.connection.createMany({
      data: [
        {
          id: newId(),
          requesterId: u1,
          addresseeId: u4,
          pairKey: [u1, u4].sort().join(':'),
          status: 'accepted',
          createdAt: at('2026-12-01T08:00:00Z'),
          respondedAt: at('2026-12-01T22:00:00Z'),
        },
        {
          id: newId(),
          requesterId: u2,
          addresseeId: u4,
          pairKey: [u2, u4].sort().join(':'),
          status: 'declined',
          createdAt: at('2026-12-01T08:00:00Z'),
          respondedAt: at('2026-12-01T09:00:00Z'),
          declinedAt: at('2026-12-01T09:00:00Z'),
        },
      ],
    });

    // Saves: u1's counts; restricted u3's doesn't.
    const opportunityId = newId();
    const now = at('2026-11-20T00:00:00Z');
    await prisma.opportunity.create({
      data: {
        id: opportunityId,
        title: 'Grant',
        organizationName: 'Foundation',
        type: 'grant',
        sourceUrl: 'https://example.org/a',
        sourceUrlNormalized: 'https://example.org/a',
        deadlineAt: at('2027-01-31T20:59:59Z'),
        deadlineTimezone: 'Africa/Nairobi',
        deadlineDateOnly: true,
        lastCheckedAt: now,
        lastCheckedBy: u1,
        createdBy: u1,
        updatedBy: u1,
        createdAt: now,
      },
    });
    await prisma.savedOpportunity.createMany({
      data: [
        { userId: u1, opportunityId, createdAt: at('2026-12-01T12:00:00Z') },
        { userId: u3, opportunityId, createdAt: at('2026-12-01T12:00:00Z') },
      ],
    });

    // Moderation: a case opened on 1 Dec and resolved on 2 Dec, with one action.
    const caseId = newId();
    await prisma.moderationCase.create({
      data: {
        id: caseId,
        targetType: 'post',
        targetId: newId(),
        queue: 'moderation',
        openedAt: at('2026-12-01T06:00:00Z'),
        resolvedAt: at('2026-12-02T06:00:00Z'),
        status: 'resolved',
      },
    });
    await prisma.moderationAction.create({
      data: {
        id: newId(),
        caseId,
        actorId: u1,
        actorRole: 'moderator',
        action: 'hide_content',
        targetType: 'post',
        targetId: newId(),
        reason: 'Spam links',
        reasonCode: 'spam',
        reasonCategory: 'spam_scams',
        createdAt: at('2026-12-02T06:00:00Z'),
      },
    });

    // Privacy: a deletion confirmed on 1 Dec; a request received on 1 Dec and closed on 2 Dec.
    await prisma.accountDeletion.create({
      data: {
        id: newId(),
        userId: gone,
        status: 'scheduled',
        requestedAt: at('2026-12-01T05:00:00Z'),
        confirmedAt: at('2026-12-01T06:00:00Z'),
        purgeAfter: at('2026-12-08T06:00:00Z'),
        cancelTokenHash: randomUUID(),
      },
    });
    await prisma.dataSubjectRequest.create({
      data: {
        id: newId(),
        userId: u2,
        type: 'access',
        details: 'My data, please',
        status: 'completed',
        dueAt: at('2026-12-31T00:00:00Z'),
        createdAt: at('2026-12-01T07:00:00Z'),
        closedAt: at('2026-12-02T07:00:00Z'),
      },
    });

    await materializer.materialize(D1, D2);
    const { all, get } = await rows();

    expect(get(D1, 'signups')).toBe(3); // u1, u2, u4 (not the deleted account)
    expect(get(D2, 'signups')).toBe(0); // u3 is restricted: a zero row, not missing
    expect(get(D1, 'signups_verified')).toBe(2);
    expect(get(D1, 'signups', 'sector', 'agritech')).toBe(1);
    expect(get(D1, 'signups', 'sector', 'fintech')).toBe(1); // each sector counts (D-568)
    expect(get(D1, 'signups', 'sector', 'not_set')).toBe(2);
    expect(get(D1, 'signups', 'country', 'ET')).toBe(2);
    expect(get(D1, 'activated_users')).toBe(1); // u1; u4 acted after the window; u2 unverified
    expect(get(D1, 'activated_users', 'action', 'post_created')).toBe(1);
    expect(get(D1, 'wau')).toBe(1);
    expect(get(D2, 'wau')).toBe(2); // u1 and u2; restricted u3 left out
    expect(get(D2, 'mau')).toBe(2);
    expect(get(D1, 'projects_published')).toBe(1);
    expect(get(D1, 'projects_published', 'country', 'KE')).toBe(1);
    expect(get(D1, 'projects_published', 'sector', 'agritech')).toBe(1);
    expect(get(D1, 'connections')).toBe(0);
    expect(get(D2, 'connections')).toBe(1);
    expect(get(D1, 'opportunities_saved')).toBe(1);
    expect(get(D1, 'reports_opened')).toBe(1);
    expect(get(D2, 'reports_closed')).toBe(1);
    expect(get(D2, 'moderation_actions', 'type', 'hide_content')).toBe(1);
    expect(get(D1, 'account_deletions', 'type', 'confirmed')).toBe(1);
    expect(get(D1, 'data_requests_created', 'type', 'access')).toBe(1);
    expect(get(D2, 'data_requests_closed')).toBe(1);
    expect(all.every((r) => r.reportingTz === 'Africa/Addis_Ababa')).toBe(true);
  });

  it('a repeated run replaces the days instead of adding to them', async () => {
    await member('2026-12-01T10:00:00Z');
    await materializer.materialize(D1, D1);
    await materializer.materialize(D1, D1);
    const { get, all } = await rows();
    expect(get(D1, 'signups')).toBe(1);
    expect(all.filter((r) => r.metric === 'signups' && r.dimension === 'none')).toHaveLength(1);
  });
});
