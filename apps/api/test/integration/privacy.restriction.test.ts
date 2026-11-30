import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { startJobWorkers } from '../../src/jobs/runner.js';
import { contentRepository } from '../../src/modules/content/index.js';
import { Argon2PasswordHasher } from '../../src/modules/identity/infrastructure/argon2.hasher.js';
import { searchIndexer } from '../../src/modules/search/index.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs, type TestUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.12-S05b (SRS §5.3, LEG-01; A-7; D-547): the two privacy switches and the admin's processing
// restriction keep a person out of people search and the empty-feed picks; the restriction needs
// the admin's password again, is audited and emailed with its reason, and can be lifted.
const { app, container, clock, mailer } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
const PASSWORD = 'correct horse battery';
let passwordHash: string;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function settle(emails = 0) {
  const start = Date.now();
  while (
    (await prisma.outboxEvent.count({ where: { dispatchedAt: null } })) > 0 ||
    mailer.sent.length < emails
  ) {
    if (Date.now() - start > 8_000) throw new Error(`timed out; sent=${mailer.sent.length}`);
    await sleep(25);
  }
}
const inSearch = async (userId: string) =>
  (await prisma.searchDocument.count({ where: { entityType: 'profile', entityId: userId } })) > 0;
const inPicks = async (userId: string) =>
  (await contentRepository(container).members(null, [], 20)).some((m) => m.id === userId);
const setPrivacy = (c: Client, body: Record<string, unknown>) =>
  c.agent.patch('/api/v1/me/privacy').set('X-CSRF-Token', c.csrf).send(body);
const restrict = (c: Client, userId: string, reason = 'Objection under the data rules') =>
  c.agent
    .put(`/api/v1/admin/users/${userId}/processing-restriction`)
    .set('X-CSRF-Token', c.csrf)
    .send({ reason });
const lift = (c: Client, userId: string) =>
  c.agent
    .delete(`/api/v1/admin/users/${userId}/processing-restriction`)
    .set('X-CSRF-Token', c.csrf);

let a: TestUser;
let member: Client;
let admin: Client;
beforeAll(async () => {
  passwordHash = await new Argon2PasswordHasher().hash(PASSWORD);
  await startJobWorkers(container);
});
beforeEach(async () => {
  await truncateAll(prisma);
  clock.set(new Date());
  mailer.clear();
  a = await createVerifiedUser(container, { displayName: 'Abebe' });
  await prisma.profile.update({ where: { userId: a.id }, data: { visibility: 'public' } });
  await searchIndexer(container).index('profile', a.id);
  member = await signInAs(app, container, a);
  admin = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { roles: ['member', 'admin'], passwordHash }),
  );
});
afterAll(() => container.lifecycle.shutdown());

describe('[A-7] the privacy switches', () => {
  it('both on by default; each one keeps the person out of search or picks', async () => {
    await prisma.userPreference.create({ data: { userId: a.id, settings: { other: 'kept' } } });
    const initial = await member.agent.get('/api/v1/me/privacy').expect(200);
    expect(initial.body.data).toEqual({
      showInPeopleSearch: true,
      showInSuggestions: true,
      processingRestricted: false,
    });
    expect(await inSearch(a.id)).toBe(true);
    expect(await inPicks(a.id)).toBe(true);
    await setPrivacy(member, {}).expect(422);

    await setPrivacy(member, { showInPeopleSearch: false }).expect(200);
    await settle();
    expect(await inSearch(a.id)).toBe(false);
    expect(await inPicks(a.id)).toBe(true);

    const res = await setPrivacy(member, { showInSuggestions: false }).expect(200);
    expect(res.body.data).toMatchObject({ showInPeopleSearch: false, showInSuggestions: false });
    expect(await inPicks(a.id)).toBe(false);
    // Other modules' settings stay as they were.
    expect(
      (await prisma.userPreference.findUniqueOrThrow({ where: { userId: a.id } })).settings,
    ).toMatchObject({
      other: 'kept',
    });

    await setPrivacy(member, { showInPeopleSearch: true, showInSuggestions: true }).expect(200);
    await settle();
    expect(await inSearch(a.id)).toBe(true);
    expect(await inPicks(a.id)).toBe(true);
  });
});

describe('[SRS §5.3] processing restriction', () => {
  it('admin only, with the password again; out of search and picks; emailed; lifted', async () => {
    await restrict(member, a.id).expect(403);
    expect((await restrict(admin, a.id).expect(403)).body.error.code).toBe('REAUTH_REQUIRED');
    await admin.agent
      .post('/api/v1/auth/reauthenticate')
      .set('X-CSRF-Token', admin.csrf)
      .send({ password: PASSWORD })
      .expect(204);
    await restrict(admin, a.id, 'x').expect(422);
    await restrict(admin, a.id).expect(204);
    await settle(1);
    expect(await inSearch(a.id)).toBe(false);
    expect(await inPicks(a.id)).toBe(false);
    expect(mailer.sent[0]!.subject).toBe('We have restricted how we use your AyoungVest data');
    expect(mailer.sent[0]!.text).toContain('Reason: Objection under the data rules');
    expect((await member.agent.get('/api/v1/me/privacy').expect(200)).body.data).toMatchObject({
      processingRestricted: true,
    });
    expect(await prisma.auditEvent.count({ where: { action: 'privacy.restriction.apply' } })).toBe(
      1,
    );

    // The admin user page reads it (S07b); members can't.
    const status = await admin.agent
      .get(`/api/v1/admin/users/${a.id}/processing-restriction`)
      .expect(200);
    expect(status.body.data).toMatchObject({ reason: 'Objection under the data rules' });
    await member.agent.get(`/api/v1/admin/users/${a.id}/processing-restriction`).expect(403);

    await lift(admin, a.id).expect(204);
    expect(
      (await admin.agent.get(`/api/v1/admin/users/${a.id}/processing-restriction`).expect(200)).body
        .data,
    ).toBeNull();
    await settle(2);
    expect(mailer.sent[1]!.subject).toBe('The restriction on your AyoungVest data has been lifted');
    expect(await inSearch(a.id)).toBe(true);
    expect(await inPicks(a.id)).toBe(true);
    expect((await lift(admin, a.id).expect(404)).body.error.code).toBe('RESTRICTION_NOT_FOUND');
  });
});

describe('[LEG-01] consents with their dates (PP1.12-S07a)', () => {
  it("lists the member's own consents, newest first", async () => {
    const granted = new Date(clock.now().getTime() - 86_400_000);
    await prisma.consent.createMany({
      data: [
        { id: randomUUID(), userId: a.id, kind: 'terms', documentVersion: '1', grantedAt: granted },
        {
          id: randomUUID(),
          userId: a.id,
          kind: 'data_hosting',
          documentVersion: '2',
          grantedAt: clock.now(),
          withdrawnAt: clock.now(),
        },
      ],
    });
    const res = await member.agent.get('/api/v1/me/consents').expect(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.data).toEqual([
      expect.objectContaining({ kind: 'data_hosting', withdrawnAt: clock.now().toISOString() }),
      expect.objectContaining({
        kind: 'terms',
        grantedAt: granted.toISOString(),
        withdrawnAt: null,
      }),
    ]);
  });
});
