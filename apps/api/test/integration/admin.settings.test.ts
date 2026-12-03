import { randomUUID } from 'node:crypto';

import { SETTING_KEYS } from '@ayoungvest/shared';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';

import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { expectAudited } from '../helpers/audit.js';
import { asVisitor, createVerifiedUser, signInAs, type TestUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.13-S03a (ADM-01, TRS-06; D-559 A-6, D-574): GET /admin/settings and PUT /admin/settings/:key.
// Admins only; a change needs a recent password re-entry, is checked against its key's schema and
// is audited with the old and new values; the legal versions are read-only. The urgent reasons
// setting decides which new reports make a case urgent.
const { app, container, clock } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
const SETTINGS = '/api/v1/admin/settings';
type Client = Awaited<ReturnType<typeof signInAs>>;

// Settings keys are fixed and Redis is shared with other test files: clear their cache entries.
const clearCache = async () => {
  for (const key of SETTING_KEYS) await container.cache.del(`settings:v1:${key}`);
};

beforeEach(async () => {
  await truncateAll(prisma);
  await clearCache();
});
afterEach(clearCache);
afterAll(() => container.lifecycle.shutdown());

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
const asAdmin = async (opts?: { reauth?: boolean }) =>
  signedIn(await createVerifiedUser(container, { roles: ['member', 'admin'] }), opts);
const put = (client: Client, key: string, body: unknown) =>
  client.agent.put(`${SETTINGS}/${key}`).set('X-CSRF-Token', client.csrf).send(body);
const settingOf = async (client: Client, key: string) =>
  (await client.agent.get(SETTINGS).expect(200)).body.data.settings.find(
    (s: { key: string }) => s.key === key,
  );

describe('[ADM-01] platform settings', () => {
  it('lists every key with its default; the legal versions are read-only', async () => {
    const admin = await asAdmin();
    const res = await admin.agent.get(SETTINGS).expect(200);
    expect(res.body.data.reportingTz).toBe(container.config.REPORTING_TZ); // PP1.13-S05a
    const byKey = Object.fromEntries(
      res.body.data.settings.map((s: { key: string }) => [s.key, s]),
    ) as Record<string, { value: unknown; readOnly: boolean; updatedAt: string | null }>;
    expect(Object.keys(byKey)).toEqual([...SETTING_KEYS]);
    expect(byKey['legal.currentVersions']!.readOnly).toBe(true);
    expect(byKey['opportunities.recheckDays']).toEqual({
      key: 'opportunities.recheckDays',
      value: 30,
      readOnly: false,
      updatedAt: null,
    });
    expect(byKey['moderation.urgentReasons']!.value).toEqual(['scam_fraud']);
    expect(byKey['support.scamGuidanceUrl']!.value).toBeNull();
    expect(byKey['site.announcementBanner']!.value).toBeNull(); // PP1.13-S03b
  });

  it('an admin changes a setting after re-authenticating; audited with old and new values', async () => {
    const admin = await asAdmin();
    const res = await put(admin, 'opportunities.recheckDays', { value: 45 }).expect(200);
    expect(res.body.data).toMatchObject({ key: 'opportunities.recheckDays', value: 45 });
    expect(res.body.data.updatedAt).not.toBeNull();
    await expectAudited(container, 'settings.value.updated', 'opportunities.recheckDays', {
      actorId: admin.user.id,
      metadata: { before: 30, after: 45 },
    });
    expect((await settingOf(admin, 'opportunities.recheckDays')).value).toBe(45);

    // The same value again changes nothing and isn't audited again.
    await put(admin, 'opportunities.recheckDays', { value: 45 }).expect(200);
    expect(await prisma.auditEvent.count({ where: { action: 'settings.value.updated' } })).toBe(1);
  });

  it('the scam guidance link can be set and cleared again (stored as null)', async () => {
    const admin = await asAdmin();
    const url = 'https://help.example.org/scams';
    await put(admin, 'support.scamGuidanceUrl', { value: url }).expect(200);
    expect((await settingOf(admin, 'support.scamGuidanceUrl')).value).toBe(url);
    await put(admin, 'support.scamGuidanceUrl', { value: null }).expect(200);
    const cleared = await settingOf(admin, 'support.scamGuidanceUrl');
    expect(cleared.value).toBeNull();
    expect(cleared.updatedAt).not.toBeNull();
  });

  it.each([
    ['recheck days below 7', 'opportunities.recheckDays', { value: 6 }],
    ['recheck days above 180', 'opportunities.recheckDays', { value: 181 }],
    ['recheck days as text', 'opportunities.recheckDays', { value: '30' }],
    ['urgent reasons without scam or fraud', 'moderation.urgentReasons', { value: ['spam'] }],
    ['an unknown reason', 'moderation.urgentReasons', { value: ['scam_fraud', 'rude'] }],
    ['an http link', 'support.scamGuidanceUrl', { value: 'http://help.example.org' }],
    ['no value', 'opportunities.recheckDays', {}],
    ['an unknown key', 'site.colour', { value: 1 }],
  ])('%s → 422, nothing changed', async (_case, key, body) => {
    const admin = await asAdmin();
    const res = await put(admin, key, body).expect(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    expect(await prisma.platformSetting.count()).toBe(0);
    expect(await prisma.auditEvent.count({ where: { action: 'settings.value.updated' } })).toBe(0);
  });

  it('the legal versions can’t be changed → 409 SETTING_READ_ONLY', async () => {
    const admin = await asAdmin();
    const res = await put(admin, 'legal.currentVersions', { value: { terms: '2' } }).expect(409);
    expect(res.body.error.code).toBe('SETTING_READ_ONLY');
  });

  it('without a recent password re-entry → 403 REAUTH_REQUIRED; without CSRF → 403', async () => {
    const stale = await asAdmin({ reauth: false });
    const res = await put(stale, 'opportunities.recheckDays', { value: 45 }).expect(403);
    expect(res.body.error.code).toBe('REAUTH_REQUIRED');
    const admin = await asAdmin();
    await admin.agent.put(`${SETTINGS}/opportunities.recheckDays`).send({ value: 45 }).expect(403);
    expect(await prisma.platformSetting.count()).toBe(0);
  });

  it('[TRS-03] a reason added to the urgent reasons makes new reports urgent (cache cleared)', async () => {
    const admin = await asAdmin();
    const author = await createVerifiedUser(container);
    const reporter = await signInAs(app, container, await createVerifiedUser(container));
    const reportPost = async () => {
      const id = newId();
      const now = clock.now();
      await prisma.post.create({
        data: { id, authorId: author.id, body: 'Rude words', category: 'progress', createdAt: now },
      });
      await prisma.contentRevision.create({
        data: { id: newId(), targetType: 'post', targetId: id, body: 'Rude words', createdAt: now },
      });
      const res = await reporter.agent
        .post('/api/v1/reports')
        .set('X-CSRF-Token', reporter.csrf)
        .send({ targetType: 'post', targetId: id, reason: 'harassment' })
        .expect(201);
      const row = await prisma.report.findUniqueOrThrow({ where: { id: res.body.data.id } });
      return prisma.moderationCase.findUniqueOrThrow({ where: { id: row.caseId } });
    };

    expect((await reportPost()).urgent).toBe(false); // the default is read, and cached
    const res = await put(admin, 'moderation.urgentReasons', {
      value: ['harassment', 'scam_fraud', 'harassment'],
    }).expect(200);
    expect(res.body.data.value).toEqual(['scam_fraud', 'harassment']); // list order, no repeats
    expect((await reportPost()).urgent).toBe(true);
  });

  describe('[SEC-01] authorization', () => {
    it('visitors 401; members, curators and moderators 403 on both routes', async () => {
      await asVisitor(app).get(SETTINGS).expect(401);
      for (const roles of [['member'], ['member', 'curator'], ['member', 'moderator']]) {
        const client = await signedIn(await createVerifiedUser(container, { roles }));
        await client.agent.get(SETTINGS).expect(403);
        await put(client, 'opportunities.recheckDays', { value: 45 }).expect(403);
      }
      expect(await prisma.platformSetting.count()).toBe(0);
    });
  });
});
