import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { adminUsersService } from '../../src/modules/admin/index.js';
import { buildTestApp } from '../helpers/app.js';
import { expectAudited } from '../helpers/audit.js';
import { asVisitor, createVerifiedUser, signInAs, type TestUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.2-S02 (ADM-01, TRS-06, C-1): admin user search and detail, role management with reason,
// re-authentication, the last-admin guard and the audit entry in the same transaction.
const { app, container, clock } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
const USERS = '/api/v1/admin/users';
const roles = (id: string) => `${USERS}/${id}/roles`;

type Role = 'member' | 'curator' | 'moderator' | 'admin';
type Client = Awaited<ReturnType<typeof signInAs>>;

let admin: TestUser;
let target: TestUser;

async function staff(...extra: Role[]) {
  return createVerifiedUser(container, { roles: ['member', ...extra] });
}
/** Signed in, with the password re-entered just now (SEC-03). */
async function signedIn(user: TestUser, { reauth = true } = {}): Promise<Client> {
  const client = await signInAs(app, container, user);
  if (reauth) {
    await prisma.session.update({
      where: { id: client.sessionId },
      data: { reauthAt: clock.now() },
    });
  }
  return client;
}
const setRoles = (client: Client, id: string, body: unknown) =>
  client.agent.put(roles(id)).set('X-CSRF-Token', client.csrf).send(body);
const ids = (body: { data: { id: string }[] }) => body.data.map((u) => u.id);

beforeEach(async () => {
  await truncateAll(prisma);
  admin = await createVerifiedUser(container, {
    email: 'almaz@example.com',
    displayName: 'Almaz Admin',
    roles: ['member', 'admin'],
  });
  target = await createVerifiedUser(container, {
    email: 'tigist.b@example.com',
    displayName: 'Tigist Bekele',
  });
});
afterAll(() => prisma.$disconnect());

describe('[SEC-01] authorization', () => {
  it('visitors get 401 on all three routes', async () => {
    await asVisitor(app).get(USERS).expect(401);
    await asVisitor(app).get(`${USERS}/${target.id}`).expect(401);
    await asVisitor(app).put(roles(target.id)).send({ roles: [], reason: 'because' }).expect(401);
  });

  it.each([['member'], ['curator']] as const)('%s gets 403 on all three routes', async (role) => {
    const client = await signedIn(role === 'member' ? await staff() : await staff(role));
    await client.agent.get(USERS).expect(403);
    await client.agent.get(`${USERS}/${target.id}`).expect(403);
    await setRoles(client, target.id, { roles: ['member'], reason: 'because' }).expect(403);
  });

  it('moderators search and view users but cannot change roles', async () => {
    const client = await signedIn(await staff('moderator'));
    await client.agent.get(USERS).expect(200);
    await client.agent.get(`${USERS}/${target.id}`).expect(200);
    const res = await setRoles(client, target.id, { roles: ['curator'], reason: 'because' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });
});

describe('GET /admin/users', () => {
  it('searches by email prefix, name fragment (any case) and id', async () => {
    const client = await signedIn(admin);
    const byEmail = await client.agent.get(USERS).query({ q: 'TIGIST.B@' }).expect(200);
    expect(ids(byEmail.body)).toEqual([target.id]);
    const byName = await client.agent.get(USERS).query({ q: 'bek' }).expect(200);
    expect(ids(byName.body)).toEqual([target.id]);
    const byId = await client.agent.get(USERS).query({ q: target.id.toUpperCase() }).expect(200);
    expect(ids(byId.body)).toEqual([target.id]);
    expect(byId.body.data[0]).toMatchObject({
      email: 'tigist.b@example.com',
      displayName: 'Tigist Bekele',
      roles: ['member'],
      status: 'active',
      emailVerified: true,
    });
  });

  it('filters by role and status and pages newest first', async () => {
    const suspended = await createVerifiedUser(container, { status: 'suspended' });
    const client = await signedIn(admin);
    const admins = await client.agent.get(USERS).query({ role: 'admin' }).expect(200);
    expect(ids(admins.body)).toEqual([admin.id]);
    const byStatus = await client.agent.get(USERS).query({ status: 'suspended' }).expect(200);
    expect(ids(byStatus.body)).toEqual([suspended.id]);
    const first = await client.agent.get(USERS).query({ limit: 2 }).expect(200);
    expect(ids(first.body)).toEqual([suspended.id, target.id]);
    const second = await client.agent
      .get(USERS)
      .query({ limit: 2, cursor: first.body.nextCursor })
      .expect(200);
    expect(ids(second.body)).toEqual([admin.id]);
    expect(second.body.nextCursor).toBeNull();
  });

  it('moderators see no emails and "@" queries match names only (D-252)', async () => {
    const client = await signedIn(await staff('moderator'));
    const byEmail = await client.agent.get(USERS).query({ q: 'tigist.b@' }).expect(200);
    expect(byEmail.body.data).toEqual([]);
    const byName = await client.agent.get(USERS).query({ q: 'Tigist' }).expect(200);
    expect(byName.body.data[0]).toMatchObject({ id: target.id, email: null });
    const detail = await client.agent.get(`${USERS}/${target.id}`).expect(200);
    expect(detail.body.data.email).toBeNull();
  });
});

describe('GET /admin/users/:id', () => {
  it('returns the basics and audit-derived counts (D-f)', async () => {
    const client = await signedIn(admin);
    await setRoles(client, target.id, { roles: ['curator'], reason: 'helps with curation' }).expect(
      200,
    );
    const res = await client.agent.get(`${USERS}/${target.id}`).expect(200);
    expect(res.body.data).toMatchObject({
      id: target.id,
      roles: ['member', 'curator'],
      lastActiveAt: null,
      counts: { auditActionsOnUser: 1, auditActionsByUser: 0 },
    });
    const self = await client.agent.get(`${USERS}/${admin.id}`).expect(200);
    expect(self.body.data.counts).toEqual({ auditActionsOnUser: 0, auditActionsByUser: 1 });
  });

  it('an unknown id → 404', async () => {
    const client = await signedIn(admin);
    const res = await client.agent.get(`${USERS}/${randomUUID()}`).expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

describe('PUT /admin/users/:id/roles', () => {
  it('[ADM-01] sets roles with a reason, audited with before and after roles (TRS-06)', async () => {
    const client = await signedIn(admin);
    const res = await setRoles(client, target.id, {
      roles: ['curator'],
      reason: 'runs the opportunity desk',
    }).expect(200);
    expect(res.body.data).toEqual({ id: target.id, roles: ['member', 'curator'] });
    await expectAudited(container, 'user.roles.set', target.id, {
      reason: 'runs the opportunity desk',
      actorId: admin.id,
      metadata: { before: ['member'], after: ['member', 'curator'] },
    });
    const entry = await prisma.auditEvent.findFirstOrThrow({ where: { targetId: target.id } });
    expect(JSON.stringify(entry.metadata)).not.toMatch(/tigist|example\.com/i);
  });

  it('keeps member: an empty list becomes ["member"]', async () => {
    await prisma.userRole.create({ data: { userId: target.id, role: 'curator' } });
    const client = await signedIn(admin);
    const res = await setRoles(client, target.id, { roles: [], reason: 'no longer curating' });
    expect(res.body.data.roles).toEqual(['member']);
  });

  it.each([
    ['a missing reason', { roles: ['curator'] }],
    ['a 4-character reason', { roles: ['curator'], reason: 'abcd' }],
    ['a 501-character reason', { roles: ['curator'], reason: 'x'.repeat(501) }],
    ['an unknown role', { roles: ['owner'], reason: 'because' }],
  ])('%s → 422', async (_case, body) => {
    const client = await signedIn(admin);
    const res = await setRoles(client, target.id, body).expect(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    expect(await prisma.auditEvent.count()).toBe(0);
  });

  it('without a recent password re-entry → 403 REAUTH_REQUIRED', async () => {
    const client = await signedIn(admin, { reauth: false });
    const res = await setRoles(client, target.id, { roles: ['curator'], reason: 'because' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('REAUTH_REQUIRED');
  });

  it('without the CSRF token → 403 CSRF_INVALID', async () => {
    const client = await signedIn(admin);
    const res = await client.agent
      .put(roles(target.id))
      .send({ roles: ['curator'], reason: 'because' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_INVALID');
  });

  it('the last admin cannot remove their own admin role; with a second admin they can', async () => {
    const client = await signedIn(admin);
    const blocked = await setRoles(client, admin.id, { roles: [], reason: 'stepping down' });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('LAST_ADMIN');
    await staff('admin');
    await setRoles(client, admin.id, { roles: [], reason: 'stepping down' }).expect(200);
  });

  it('two admins demoting each other at once: exactly one succeeds', async () => {
    const other = await staff('admin');
    const a = await signedIn(admin);
    const b = await signedIn(other);
    const results = await Promise.all([
      setRoles(a, other.id, { roles: [], reason: 'demote the other' }),
      setRoles(b, admin.id, { roles: [], reason: 'demote the other' }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(results.find((r) => r.status === 409)!.body.error.code).toBe('LAST_ADMIN');
    expect(await prisma.userRole.count({ where: { role: 'admin' } })).toBe(1);
  });

  it.each([
    ['unverified', { verified: false }],
    ['suspended', { status: 'suspended' as const }],
  ])('a staff role for an %s account → 409 USER_NOT_ELIGIBLE (A-6)', async (_case, overrides) => {
    const user = await createVerifiedUser(container, overrides);
    const client = await signedIn(admin);
    const res = await setRoles(client, user.id, { roles: ['moderator'], reason: 'help moderate' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('USER_NOT_ELIGIBLE');
  });

  it('the same roles again → 200 with no audit entry (A-7)', async () => {
    const client = await signedIn(admin);
    const res = await setRoles(client, target.id, { roles: ['member'], reason: 'no change' });
    expect(res.status).toBe(200);
    expect(await prisma.auditEvent.count()).toBe(0);
  });

  it('the target gets the new roles on its next request', async () => {
    const targetClient = await signedIn(target);
    await targetClient.agent.get(USERS).expect(403);
    const client = await signedIn(admin);
    await setRoles(client, target.id, { roles: ['curator'], reason: 'curates now' }).expect(200);
    await targetClient.agent.get(USERS).expect(403); // curators can't search users
    await setRoles(client, target.id, { roles: ['admin'], reason: 'promoted to admin' }).expect(
      200,
    );
    await targetClient.agent.get(USERS).expect(200);
  });
});

describe('bootstrapAdmin (admin:create, T7)', () => {
  const service = () => adminUsersService(container);

  it('promotes a verified account, audited as system', async () => {
    await service().bootstrapAdmin(' Tigist.B@Example.com ');
    const row = await prisma.userRole.findUnique({
      where: { userId_role: { userId: target.id, role: 'admin' } },
    });
    expect(row).not.toBeNull();
    await expectAudited(container, 'user.roles.set', target.id, {
      reason: 'bootstrap first admin',
      actorId: null,
    });
  });

  it('refuses a missing, unverified or already-admin account', async () => {
    await createVerifiedUser(container, { email: 'new@example.com', verified: false });
    await expect(service().bootstrapAdmin('nobody@example.com')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(service().bootstrapAdmin('new@example.com')).rejects.toMatchObject({
      code: 'USER_NOT_ELIGIBLE',
    });
    await expect(service().bootstrapAdmin('almaz@example.com')).rejects.toMatchObject({
      code: 'ALREADY_ADMIN',
    });
    expect(await prisma.auditEvent.count()).toBe(0);
  });
});
