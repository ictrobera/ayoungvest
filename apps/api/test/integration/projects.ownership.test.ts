import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { registerOutboxHandlers } from '../../src/jobs/index.js';
import { ownershipService } from '../../src/modules/projects/index.js';
import { OutboxDispatcher, OutboxHandlerRegistry } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { expectAudited } from '../helpers/audit.js';
import { createVerifiedUser, signInAs, type TestUser } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.7-S06 (PRJ-12, D-c, A-5, A-7): ownership offers and the account-deletion handover.
const DAY = 86_400_000;
const clock = new FakeClock(new Date());
const { app, container } = buildTestApp({ clock, queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let owner: Client;
let admin: Client;
let editor: Client;
let id: string;

const quiet = { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} };
const registry = new OutboxHandlerRegistry();
const dispatcher = new OutboxDispatcher({
  prisma,
  registry,
  clock,
  logger: quiet,
  errorReporter: { captureException: () => {}, flush: async () => {} },
  instanceId: 't',
  workerMode: 'separate',
  random: () => 0.5,
});
const deliver = async () => {
  while ((await dispatcher.pollOnce()) > 0);
};
const types = async (client: Client) => {
  await deliver();
  const rows = await prisma.notification.findMany({ where: { userId: client.user.id } });
  return rows.map((n) => n.type).sort();
};
/** Signed in, with the password re-entered just now (SEC-03, A-7). */
async function signedIn(user: TestUser, reauth = true): Promise<Client> {
  const client = await signInAs(app, container, user);
  if (reauth) {
    await prisma.session.update({
      where: { id: client.sessionId },
      data: { reauthAt: clock.now() },
    });
  }
  return client;
}
const send = (client: Client, method: 'post' | 'delete', path: string, body: object = {}) =>
  client.agent[method](`/api/v1${path}`).set('X-CSRF-Token', client.csrf).send(body);
const offer = (to: Client, by = owner) =>
  send(by, 'post', `/projects/${id}/ownership-offers`, { toUserId: to.user.id });
const permissionOf = async (userId: string) =>
  (
    await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: id, userId } },
    })
  )?.permission ?? null;

beforeAll(() => registerOutboxHandlers(registry, container));
beforeEach(async () => {
  await truncateAll(prisma);
  for (const key of await container.redis.keys('cache:blocks:*')) await container.redis.del(key);
  clock.set(new Date());
  owner = await signedIn(await createVerifiedUser(container, { displayName: 'Abebe' }));
  admin = await signedIn(await createVerifiedUser(container, { displayName: 'Sara' }));
  editor = await signedIn(await createVerifiedUser(container, { displayName: 'Hana' }));
  id = (
    await send(owner, 'post', '/projects', {
      title: 'Soil sensors',
      summary: 'Sensors.',
      type: 'startup',
      stage: 'idea',
      primarySector: 'agritech',
    }).expect(201)
  ).body.data.id;
  await prisma.project.update({
    where: { id },
    data: { status: 'published', visibility: 'members', publishedAt: clock.now() },
  });
  clock.advance(1000);
  for (const [client, permission] of [
    [admin, 'admin'],
    [editor, 'editor'],
  ] as const) {
    await prisma.projectMember.create({
      data: { projectId: id, userId: client.user.id, permission, joinedAt: clock.now() },
    });
    clock.advance(1000);
  }
});
afterAll(() => container.lifecycle.shutdown());

describe('[D-c] offering ownership', () => {
  it('the owner offers (re-authenticated); one open offer; the member is told', async () => {
    const stale = await signedIn(owner.user, false);
    expect((await offer(editor, stale).expect(403)).body.error.code).toBe('REAUTH_REQUIRED');
    const oid = (await offer(editor).expect(201)).body.data.id;
    expect(await types(editor)).toEqual(['project.ownership_offered']);
    expect((await offer(admin).expect(409)).body.error.code).toBe('OFFER_PENDING');
    const mine = (await editor.agent.get('/api/v1/me/ownership-offers').expect(200)).body.data;
    expect(mine).toEqual([
      expect.objectContaining({
        id: oid,
        project: { id, title: 'Soil sensors' },
        from: expect.objectContaining({ displayName: 'Abebe' }),
      }),
    ]);
    expect(
      (await owner.agent.get(`/api/v1/projects/${id}/ownership-offer`).expect(200)).body.data,
    ).toMatchObject({ id: oid });
    await admin.agent.get(`/api/v1/projects/${id}/ownership-offer`).expect(403);
  });

  it('only the owner; only to a verified, active teammate not blocked either way', async () => {
    await offer(editor, admin).expect(403);
    const outsider = await signedIn(await createVerifiedUser(container));
    await offer(outsider).expect(404);
    await prisma.user.update({ where: { id: editor.user.id }, data: { emailVerifiedAt: null } });
    expect((await offer(editor).expect(409)).body.error.code).toBe('NOT_ELIGIBLE_FOR_OWNERSHIP');
    await admin.agent
      .put(`/api/v1/blocks/${owner.user.id}`)
      .set('X-CSRF-Token', admin.csrf)
      .expect(204);
    await offer(admin).expect(404);
  });
});

describe('[PRJ-12, D-c, A-5, A-7] answering', () => {
  it('accept (re-authenticated): the new owner, the old one an admin; audited and recorded', async () => {
    const oid = (await offer(editor).expect(201)).body.data.id;
    const stale = await signedIn(editor.user, false);
    await send(stale, 'post', `/ownership-offers/${oid}/accept`).expect(403);
    expect(
      (await send(editor, 'post', `/ownership-offers/${oid}/accept`).expect(200)).body.data,
    ).toEqual({ projectId: id });
    expect((await prisma.project.findUnique({ where: { id } }))?.ownerId).toBe(editor.user.id);
    expect([await permissionOf(editor.user.id), await permissionOf(owner.user.id)]).toEqual([
      'owner',
      'admin',
    ]);
    await expectAudited(container, 'project.ownership.transferred', id, {
      actorId: editor.user.id,
      metadata: { from: owner.user.id, to: editor.user.id, offerId: oid },
    });
    expect(await prisma.projectRevision.count({ where: { projectId: id, section: 'team' } })).toBe(
      1,
    );
    expect(await types(owner)).toEqual(['project.ownership_accepted']);
    await send(editor, 'post', `/ownership-offers/${oid}/accept`).expect(404);
    // The new owner can now offer it on; the old owner can't.
    await offer(owner, editor).expect(201);
  });

  it('decline: the owner is told; cancel: the notice is taken back', async () => {
    const first = (await offer(editor).expect(201)).body.data.id;
    await send(editor, 'post', `/ownership-offers/${first}/decline`).expect(204);
    expect(await types(owner)).toEqual(['project.ownership_declined']);
    const second = (await offer(admin).expect(201)).body.data.id;
    await send(owner, 'delete', `/projects/${id}/ownership-offers/${second}`).expect(204);
    expect(await types(admin)).toEqual([]);
    await send(admin, 'post', `/ownership-offers/${second}/accept`).expect(404);
  });

  it('a teammate who leaves loses the offer, silently', async () => {
    const oid = (await offer(editor).expect(201)).body.data.id;
    await editor.agent
      .delete(`/api/v1/projects/${id}/members/${editor.user.id}`)
      .set('X-CSRF-Token', editor.csrf)
      .expect(204);
    await deliver();
    expect((await prisma.projectOwnershipOffer.findUnique({ where: { id: oid } }))?.status).toBe(
      'cancelled',
    );
    expect(await types(owner)).toEqual([]);
  });

  it('expires after 14 days; both are told once', async () => {
    const oid = (await offer(editor).expect(201)).body.data.id;
    clock.advance(14 * DAY);
    editor = await signedIn(editor.user);
    await send(editor, 'post', `/ownership-offers/${oid}/accept`).expect(404);
    expect(await ownershipService(container).expire()).toBe(1);
    expect(await ownershipService(container).expire()).toBe(0);
    expect(await types(owner)).toEqual(['project.ownership_offer_expired']);
    expect(await types(editor)).toEqual([
      'project.ownership_offer_expired',
      'project.ownership_offered',
    ]);
    owner = await signedIn(owner.user);
    await offer(admin).expect(201); // A-2
  });
});

describe('[D-c] the account-deletion handover (for P1.12)', () => {
  it('the longest-serving admin becomes the owner, audited as the system', async () => {
    const later = await signedIn(await createVerifiedUser(container));
    await prisma.projectMember.create({
      data: { projectId: id, userId: later.user.id, permission: 'admin', joinedAt: clock.now() },
    });
    expect(
      await ownershipService(container).systemTransferOnAccountDeletion(id, owner.user.id),
    ).toBe('transferred');
    expect((await prisma.project.findUnique({ where: { id } }))?.ownerId).toBe(admin.user.id);
    const row = await prisma.auditEvent.findFirst({
      where: { action: 'project.ownership.transferred', targetId: id },
    });
    expect(row).toMatchObject({ actorRole: 'system', actorId: null });
    expect(row?.metadata).toMatchObject({ reason: 'account_deletion' });
  });

  it('with no admin: a published project is archived and the team told', async () => {
    await prisma.projectMember.update({
      where: { projectId_userId: { projectId: id, userId: admin.user.id } },
      data: { permission: 'editor' },
    });
    expect(
      await ownershipService(container).systemTransferOnAccountDeletion(id, owner.user.id),
    ).toBe('archived');
    expect((await prisma.project.findUnique({ where: { id } }))?.status).toBe('archived');
    expect(await types(editor)).toEqual(['project.archived']);
    expect(
      await ownershipService(container).systemTransferOnAccountDeletion(id, editor.user.id),
    ).toBe('unchanged');
  });
});
