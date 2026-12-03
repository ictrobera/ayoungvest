import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.13-S02c (ADM-02; D-559, D-572): GET /moderation/metrics. Moderators see the moderation metrics
// of their own queue, admins of every queue, curators and members nothing. Series follow the admin
// metrics rules; the median time to resolution and overdue urgent cases come with them.
const { app, container, clock } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
const URL = '/api/v1/moderation/metrics';
const RANGE = '?from=2026-12-07&to=2026-12-09';

// Wednesday 9 December 2026, 12:00 in Addis Ababa (UTC+3).
const NOW = new Date('2026-12-09T09:00:00Z');
const at = (iso: string) => new Date(iso);

beforeEach(async () => {
  await truncateAll(prisma);
  clock.set(NOW);
});
afterAll(() => container.lifecycle.shutdown());

async function agentFor(roles: string[]) {
  const user = await createVerifiedUser(container, { roles });
  return { user, agent: (await signInAs(app, container, user)).agent };
}

type Queue = 'moderation' | 'curation' | 'admin';

async function seedCase(
  queue: Queue,
  openedAt: string,
  extra: { resolvedAt?: string; urgentDue?: string } = {},
): Promise<string> {
  const id = newId();
  await prisma.moderationCase.create({
    data: {
      id,
      targetType: 'post',
      targetId: newId(),
      queue,
      openedAt: at(openedAt),
      status: extra.resolvedAt ? 'resolved' : 'open',
      resolvedAt: extra.resolvedAt ? at(extra.resolvedAt) : null,
      urgent: !!extra.urgentDue,
      reviewDueAt: extra.urgentDue ? at(extra.urgentDue) : null,
    },
  });
  return id;
}

async function seedAction(
  actorId: string,
  caseId: string | null,
  action: string,
  createdAt: string,
) {
  await prisma.moderationAction.create({
    data: {
      id: newId(),
      caseId,
      actorId,
      actorRole: 'moderator',
      action,
      targetType: 'post',
      targetId: newId(),
      reason: 'Spam links',
      createdAt: at(createdAt),
    },
  });
}

/**
 * Moderation queue: A resolved after 24 h (urgent, past its target but closed), B after 2 h, C open
 * urgent and overdue, D open urgent not yet due. Curation: F resolved after 3 h, G overdue. Admin:
 * H resolved after 50 h, I overdue. Actions on A, F and H, and one without a case.
 */
async function seed(actorId: string) {
  const a = await seedCase('moderation', '2026-12-07T06:00:00Z', {
    resolvedAt: '2026-12-08T06:00:00Z',
    urgentDue: '2026-12-08T00:00:00Z',
  });
  await seedCase('moderation', '2026-12-07T07:00:00Z', { resolvedAt: '2026-12-07T09:00:00Z' });
  await seedCase('moderation', '2026-12-08T06:00:00Z', { urgentDue: '2026-12-09T06:00:00Z' });
  await seedCase('moderation', '2026-12-08T07:00:00Z', { urgentDue: '2026-12-10T06:00:00Z' });
  const f = await seedCase('curation', '2026-12-07T07:00:00Z', {
    resolvedAt: '2026-12-07T10:00:00Z',
  });
  await seedCase('curation', '2026-12-08T06:00:00Z', { urgentDue: '2026-12-09T06:00:00Z' });
  const h = await seedCase('admin', '2026-12-07T00:00:00Z', { resolvedAt: '2026-12-09T02:00:00Z' });
  await seedCase('admin', '2026-12-08T06:00:00Z', { urgentDue: '2026-12-09T06:00:00Z' });
  await seedAction(actorId, a, 'hide_content', '2026-12-08T06:00:00Z');
  await seedAction(actorId, f, 'dismiss', '2026-12-07T10:00:00Z');
  await seedAction(actorId, h, 'remove_content', '2026-12-09T02:00:00Z');
  await seedAction(actorId, null, 'warn', '2026-12-08T08:00:00Z');
}

const byKey = (body: { metrics: { key: string }[] }) =>
  Object.fromEntries(body.metrics.map((m) => [m.key, m])) as Record<
    string,
    { total: number; series: { period: string; value: number | string; partial?: boolean }[] }
  >;

describe('[ADM-02] GET /moderation/metrics', () => {
  it("moderators see their queue's series, resolution median and overdue urgent cases", async () => {
    const { user, agent } = await agentFor(['member', 'moderator']);
    await seed(user.id);
    const res = await agent.get(URL + RANGE).expect(200);
    const body = res.body.data;
    expect(body.queues).toEqual(['moderation']);
    expect(body.metrics.map((m: { key: string }) => m.key)).toEqual([
      'reports_opened',
      'reports_closed',
      'moderation_actions',
    ]);
    const m = byKey(body);
    expect(m.reports_opened!.series).toEqual([
      { period: '2026-12-07', value: 2 },
      { period: '2026-12-08', value: 2 },
      { period: '2026-12-09', value: 0, partial: true },
    ]);
    expect(m.reports_closed!.total).toBe(2);
    expect(m.moderation_actions!.total).toBe(1);
    expect(body.resolution).toEqual({ cases: 2, medianHours: 13 });
    expect(body.overdueUrgentCases).toBe(1);
    expect(body.reportingTz).toBe('Africa/Addis_Ababa');
  });

  it('admins see every queue, and actions without a case', async () => {
    const { user, agent } = await agentFor(['member', 'admin']);
    await seed(user.id);
    const body = (await agent.get(URL + RANGE).expect(200)).body.data;
    expect(body.queues).toEqual(['moderation', 'curation', 'admin']);
    const m = byKey(body);
    expect(m.reports_opened!.total).toBe(8);
    expect(m.reports_closed!.total).toBe(4);
    expect(m.moderation_actions!.total).toBe(4);
    expect(body.resolution).toEqual({ cases: 4, medianHours: 13.5 });
    expect(body.overdueUrgentCases).toBe(3);
  });

  it('weeks start Monday; actions by type read "<5"; no resolved cases → null median', async () => {
    const { user, agent } = await agentFor(['member', 'moderator']);
    await seed(user.id);
    const week = (await agent.get(`${URL}${RANGE}&granularity=week&breakdown=type`).expect(200))
      .body.data;
    expect(byKey(week).reports_opened!.series).toEqual([
      { period: '2026-12-07', value: 4, partial: true },
    ]);
    const actions = week.metrics.find((x: { key: string }) => x.key === 'moderation_actions');
    expect(actions.breakdown).toEqual([
      {
        value: 'hide_content',
        total: '<5',
        series: [{ period: '2026-12-07', value: '<5', partial: true }],
      },
    ]);
    const empty = (await agent.get(`${URL}?from=2026-11-01&to=2026-11-02`).expect(200)).body.data;
    expect(empty.resolution).toEqual({ cases: 0, medianHours: null });
  });

  it('refuses a reversed range, more than 400 days and other breakdowns (422)', async () => {
    const { agent } = await agentFor(['member', 'moderator']);
    await agent.get(`${URL}?from=2026-12-09&to=2026-12-07`).expect(422);
    await agent.get(`${URL}?from=2025-01-01&to=2026-12-09`).expect(422);
    await agent.get(`${URL}${RANGE}&breakdown=sector`).expect(422);
  });

  describe('[SEC-01] authorization', () => {
    it('visitors 401; members and curators 403; moderators and admins 200', async () => {
      await asVisitor(app)
        .get(URL + RANGE)
        .expect(401);
      for (const roles of [['member'], ['member', 'curator']]) {
        await (await agentFor(roles)).agent.get(URL + RANGE).expect(403);
      }
      for (const roles of [
        ['member', 'moderator'],
        ['member', 'admin'],
      ]) {
        await (await agentFor(roles)).agent.get(URL + RANGE).expect(200);
      }
    });
  });
});
