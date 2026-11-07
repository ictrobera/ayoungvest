import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { auditService } from '../../src/modules/audit/index.js';
import type { Actor } from '../../src/shared/application/actor.js';
import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs, type TestUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.2-S01: GET /admin/audit-events and /admin/audit-events/verify (TRS-06: admins only).
const { app, container } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma, tx } = container;
const audit = auditService(container);
const LIST = '/api/v1/admin/audit-events';
const VERIFY = '/api/v1/admin/audit-events/verify';

let adminUser: TestUser;
let target: TestUser;
const actorOf = (user: TestUser): Actor => ({
  userId: user.id,
  roles: ['member', 'admin'],
  emailVerified: true,
  status: 'active',
});
const record = (action: string, targetType: string, targetId: string, reason?: string) =>
  tx.run((t) =>
    audit.record(t, {
      actor: actorOf(adminUser),
      action,
      targetType,
      targetId,
      ...(reason ? { reason } : {}),
    }),
  );
const seqs = (body: { data: { seq: string }[] }) => body.data.map((e) => e.seq);

beforeEach(async () => {
  await truncateAll(prisma);
  adminUser = await createVerifiedUser(container, {
    roles: ['member', 'admin'],
    displayName: 'Almaz Admin',
  });
  target = await createVerifiedUser(container, { displayName: 'Tigist Target' });
});
afterAll(() => prisma.$disconnect());

describe('[SEC-01] authorization', () => {
  it('visitors get 401 on both routes', async () => {
    for (const path of [LIST, VERIFY]) {
      const res = await asVisitor(app).get(path).expect(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    }
  });

  it.each(['member', 'curator', 'moderator'] as const)(
    '%s gets 403 on both routes',
    async (role) => {
      const roles = role === 'member' ? (['member'] as const) : (['member', role] as const);
      const user = await createVerifiedUser(container, { roles: [...roles] });
      const client = await signInAs(app, container, user);
      for (const path of [LIST, VERIFY]) {
        const res = await client.agent.get(path).expect(403);
        expect(res.body.error.code).toBe('FORBIDDEN');
      }
    },
  );

  it('admins get 200 on both routes', async () => {
    const client = await signInAs(app, container, adminUser);
    await client.agent.get(LIST).expect(200);
    await client.agent.get(VERIFY).expect(200);
  });
});

describe('GET /admin/audit-events', () => {
  it('lists newest first with a cursor and current names', async () => {
    for (let i = 1; i <= 3; i++) await record('user.roles.set', 'user', target.id, `reason ${i}`);
    const client = await signInAs(app, container, adminUser);
    const first = await client.agent.get(LIST).query({ limit: 2 }).expect(200);
    expect(seqs(first.body)).toEqual(['3', '2']);
    expect(first.body.data[0]).toMatchObject({
      actor: { id: adminUser.id, displayName: 'Almaz Admin' },
      actorRole: 'admin',
      action: 'user.roles.set',
      target: { type: 'user', id: target.id, label: 'Tigist Target' },
      reason: 'reason 3',
      metadata: {},
    });
    const second = await client.agent
      .get(LIST)
      .query({ limit: 2, cursor: first.body.nextCursor })
      .expect(200);
    expect(seqs(second.body)).toEqual(['1']);
    expect(second.body.nextCursor).toBeNull();
  });

  it('filters by actor, target and action', async () => {
    await record('user.roles.set', 'user', target.id);
    await record('opportunity.item.publish', 'opportunity', 'o-1');
    const client = await signInAs(app, container, adminUser);
    const byAction = await client.agent
      .get(LIST)
      .query({ action: 'opportunity.item.publish' })
      .expect(200);
    expect(seqs(byAction.body)).toEqual(['2']);
    const byTarget = await client.agent
      .get(LIST)
      .query({ targetType: 'user', targetId: target.id })
      .expect(200);
    expect(seqs(byTarget.body)).toEqual(['1']);
    const byActor = await client.agent.get(LIST).query({ actorId: adminUser.id }).expect(200);
    expect(seqs(byActor.body)).toEqual(['2', '1']);
    const none = await client.agent.get(LIST).query({ actorId: 'someone-else' }).expect(200);
    expect(none.body.data).toEqual([]);
  });

  it('shows a null name once the profile is gone (D-251 A-4)', async () => {
    await record('user.roles.set', 'user', target.id);
    await prisma.profile.delete({ where: { userId: target.id } });
    const client = await signInAs(app, container, adminUser);
    const res = await client.agent.get(LIST).expect(200);
    expect(res.body.data[0].target).toEqual({ type: 'user', id: target.id, label: null });
  });

  it('rejects a malformed cursor with 422', async () => {
    const client = await signInAs(app, container, adminUser);
    const res = await client.agent.get(LIST).query({ cursor: 'not-a-cursor' }).expect(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });
});

describe('GET /admin/audit-events/verify', () => {
  it('reports a valid chain with the number of checked entries', async () => {
    await record('user.roles.set', 'user', target.id);
    await record('user.roles.set', 'user', target.id);
    const client = await signInAs(app, container, adminUser);
    const res = await client.agent.get(VERIFY).expect(200);
    expect(res.body.data).toEqual({ valid: true, checkedCount: 2 });
  });
});
