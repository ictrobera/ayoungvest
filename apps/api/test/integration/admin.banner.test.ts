import { randomUUID } from 'node:crypto';

import { SETTING_KEYS } from '@ayoungvest/shared';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';

import { allExporters } from '../../src/modules/privacy/application/deletion-plan.registry.js';
import { buildTestApp } from '../helpers/app.js';
import { expectAudited } from '../helpers/audit.js';
import { asVisitor, createVerifiedUser, signInAs, type TestUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.13-S03b (ADM-01, TRS-06; D-559, D-576): the `site.announcementBanner` setting, GET /banner
// (public) and POST /me/banner-dismissals/:bannerId. Shown in [startsAt, endsAt) to its audience,
// in the requested language or English; info banners can be dismissed by signed-in members.
const { app, container, clock } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
const KEY = 'site.announcementBanner';
const HOUR = 3_600_000;
type Client = Awaited<ReturnType<typeof signInAs>>;

// Settings keys are fixed and Redis is shared with other test files: clear their cache entries.
const clearCache = async () => {
  for (const key of SETTING_KEYS) await container.cache.del(`settings:v1:${key}`);
};

beforeEach(async () => {
  await truncateAll(prisma);
  await clearCache();
  clock.set(new Date('2026-12-02T09:00:00.000Z'));
});
afterEach(clearCache);
afterAll(() => container.lifecycle.shutdown());

const at = (hours: number) => new Date(clock.now().getTime() + hours * HOUR).toISOString();
const banner = (over: Record<string, unknown> = {}) => ({
  texts: { en: 'Maintenance on Saturday from 22:00.', am: 'የጥገና ማስታወቂያ' },
  level: 'info',
  linkUrl: 'https://status.example.org',
  startsAt: at(-1),
  endsAt: at(24),
  audience: 'everyone',
  ...over,
});

async function signedIn(user: TestUser, { reauth = false } = {}): Promise<Client> {
  const client = await signInAs(app, container, user);
  if (reauth) {
    await prisma.session.update({
      where: { id: client.sessionId },
      data: { reauthAt: clock.now() },
    });
  }
  return client;
}
const asMember = async (roles = ['member']) =>
  signedIn(await createVerifiedUser(container, { roles }));
const asAdmin = async () =>
  signedIn(await createVerifiedUser(container, { roles: ['member', 'admin'] }), { reauth: true });
const setBanner = (admin: Client, value: unknown) =>
  admin.agent.put(`/api/v1/admin/settings/${KEY}`).set('X-CSRF-Token', admin.csrf).send({ value });
const shown = async (agent: Client['agent'] | ReturnType<typeof asVisitor>, query = '') =>
  (await agent.get(`/api/v1/banner${query}`).expect(200)).body.data;
const dismiss = (client: Client, id: string) =>
  client.agent.post(`/api/v1/me/banner-dismissals/${id}`).set('X-CSRF-Token', client.csrf);

describe('[ADM-01] announcement banner setting', () => {
  it('none by default; an admin sets one, audited; the server assigns its ID', async () => {
    const admin = await asAdmin();
    expect(await shown(asVisitor(app))).toBeNull();
    const res = await setBanner(admin, { ...banner(), id: 'chosen-by-admin' }).expect(200);
    const id = res.body.data.value.id as string;
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    await expectAudited(container, 'settings.value.updated', KEY, {
      actorId: admin.user.id,
      metadata: { before: null, after: { id, level: 'info' } },
    });
    const visitor = asVisitor(app);
    const res2 = await visitor.get('/api/v1/banner').expect(200);
    expect(res2.headers['cache-control']).toBe('private, no-store');
    expect(res2.body.data).toEqual({
      id,
      text: 'Maintenance on Saturday from 22:00.',
      lang: 'en',
      level: 'info',
      linkUrl: 'https://status.example.org',
      endsAt: banner().endsAt,
      dismissible: true,
    });
  });

  it('keeps its ID when only the times or audience change; a new text gets a new ID', async () => {
    const admin = await asAdmin();
    const first = (await setBanner(admin, banner()).expect(200)).body.data.value.id;
    const moved = await setBanner(admin, banner({ endsAt: at(48), audience: 'signed_in' }));
    expect(moved.body.data.value.id).toBe(first);
    const reworded = await setBanner(admin, banner({ texts: { en: 'New text.' } }));
    expect(reworded.body.data.value.id).not.toBe(first);
  });

  it.each([
    ['an end before the start', banner({ endsAt: at(-2) })],
    ['an end equal to the start', banner({ endsAt: at(-1) })],
    ['an end already passed', banner({ startsAt: at(-3), endsAt: at(-2) })],
    ['an http link', banner({ linkUrl: 'http://status.example.org' })],
    ['no English text', banner({ texts: { am: 'ማስታወቂያ' } })],
    ['text over 300 characters', banner({ texts: { en: 'a'.repeat(301) } })],
    ['a line break', banner({ texts: { en: 'Two\nlines' } })],
    ['an unknown level', banner({ level: 'danger' })],
    ['an unknown audience', banner({ audience: 'admins' })],
    ['a date without a zone', banner({ startsAt: '2026-12-02T08:00:00' })],
  ])('%s → 422, nothing stored', async (_case, value) => {
    const admin = await asAdmin();
    const res = await setBanner(admin, value).expect(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    expect(await prisma.platformSetting.count()).toBe(0);
  });

  it('an end already passed names ENDS_IN_PAST', async () => {
    const admin = await asAdmin();
    const res = await setBanner(admin, banner({ startsAt: at(-3), endsAt: at(-2) })).expect(422);
    expect(res.body.error.details).toEqual({ fieldErrors: { value: ['ENDS_IN_PAST'] } });
  });
});

describe('GET /banner', () => {
  it('shown from its start time up to (not at) its end time', async () => {
    const admin = await asAdmin();
    await setBanner(admin, banner({ startsAt: at(1), endsAt: at(3) })).expect(200);
    const visitor = asVisitor(app);
    expect(await shown(visitor)).toBeNull();
    clock.advance(HOUR);
    expect(await shown(visitor)).not.toBeNull();
    clock.advance(2 * HOUR - 1);
    expect(await shown(visitor)).not.toBeNull();
    clock.advance(1);
    expect(await shown(visitor)).toBeNull();
  });

  it('a signed-in-only banner is hidden from visitors', async () => {
    const admin = await asAdmin();
    await setBanner(admin, banner({ audience: 'signed_in' })).expect(200);
    expect(await shown(asVisitor(app))).toBeNull();
    expect(await shown((await asMember()).agent)).not.toBeNull();
  });

  it('in the requested language, or English; other languages → 422', async () => {
    const admin = await asAdmin();
    await setBanner(admin, banner()).expect(200);
    const visitor = asVisitor(app);
    expect(await shown(visitor, '?lang=am')).toMatchObject({ text: 'የጥገና ማስታወቂያ', lang: 'am' });
    expect(await shown(visitor, '?lang=om')).toMatchObject({
      text: 'Maintenance on Saturday from 22:00.',
      lang: 'en',
    });
    await visitor.get('/api/v1/banner?lang=fr').expect(422);
  });

  it('cleared by setting it to null', async () => {
    const admin = await asAdmin();
    await setBanner(admin, banner()).expect(200);
    await setBanner(admin, null).expect(200);
    expect(await shown(asVisitor(app))).toBeNull();
  });
});

describe('POST /me/banner-dismissals/:bannerId', () => {
  it('an info banner dismissed by a member stays hidden for them only; again → 204', async () => {
    const admin = await asAdmin();
    const id = (await setBanner(admin, banner()).expect(200)).body.data.value.id;
    const member = await asMember();
    const other = await asMember();
    await dismiss(member, id).expect(204);
    await dismiss(member, id).expect(204);
    expect(await shown(member.agent)).toBeNull();
    expect(await shown(other.agent)).not.toBeNull();
    expect(await shown(asVisitor(app))).not.toBeNull();
    expect(await prisma.bannerDismissal.count()).toBe(1);
  });

  it('a time-only edit keeps it dismissed; a new text shows it again and drops the old row', async () => {
    const admin = await asAdmin();
    const id = (await setBanner(admin, banner()).expect(200)).body.data.value.id;
    const member = await asMember();
    await dismiss(member, id).expect(204);
    await setBanner(admin, banner({ endsAt: at(72) })).expect(200);
    expect(await shown(member.agent)).toBeNull();
    const next = (await setBanner(admin, banner({ texts: { en: 'Now fixed.' } })).expect(200)).body
      .data.value.id;
    expect(await shown(member.agent)).toMatchObject({ id: next });
    await dismiss(member, next).expect(204);
    expect(await prisma.bannerDismissal.findMany({ select: { bannerId: true } })).toEqual([
      { bannerId: next },
    ]);
  });

  it('a warning banner → 409 BANNER_NOT_DISMISSIBLE', async () => {
    const admin = await asAdmin();
    const id = (await setBanner(admin, banner({ level: 'warning' })).expect(200)).body.data.value
      .id;
    const member = await asMember();
    const res = await dismiss(member, id).expect(409);
    expect(res.body.error.code).toBe('BANNER_NOT_DISMISSIBLE');
    expect(await shown(member.agent)).toMatchObject({ id, dismissible: false });
    expect(await prisma.bannerDismissal.count()).toBe(0);
  });

  it('a banner not shown now (other ID, not started, none) → 404 BANNER_NOT_FOUND', async () => {
    const admin = await asAdmin();
    const member = await asMember();
    expect((await dismiss(member, randomUUID()).expect(404)).body.error.code).toBe(
      'BANNER_NOT_FOUND',
    );
    const id = (await setBanner(admin, banner({ startsAt: at(2) })).expect(200)).body.data.value.id;
    await dismiss(member, id).expect(404);
    await dismiss(member, 'not-an-id').expect(422);
    expect(await prisma.bannerDismissal.count()).toBe(0);
  });

  it('without CSRF → 403', async () => {
    const admin = await asAdmin();
    const id = (await setBanner(admin, banner()).expect(200)).body.data.value.id;
    const member = await asMember();
    await member.agent.post(`/api/v1/me/banner-dismissals/${id}`).expect(403);
    expect(await prisma.bannerDismissal.count()).toBe(0);
  });

  it('[PRF-09] the dismissal is in the member’s data export', async () => {
    const admin = await asAdmin();
    const id = (await setBanner(admin, banner()).expect(200)).body.data.value.id;
    const member = await asMember();
    await dismiss(member, id).expect(204);
    const part = await allExporters()
      .find((e) => e.module === 'admin')!
      .export(member.user.id);
    expect(part.json).toMatchObject({
      bannerDismissals: [{ bannerId: id, at: clock.now().toISOString() }],
    });
  });
});

describe('[SEC-01] authorization', () => {
  it('GET /banner: visitors and every role 200', async () => {
    const admin = await asAdmin();
    await setBanner(admin, banner()).expect(200);
    expect(await shown(asVisitor(app))).not.toBeNull();
    for (const roles of [['member'], ['member', 'curator'], ['member', 'moderator']]) {
      expect(await shown((await asMember(roles)).agent)).not.toBeNull();
    }
    expect(await shown(admin.agent)).not.toBeNull();
  });

  it('dismissing: visitors 401; members, curators, moderators and admins 204', async () => {
    const admin = await asAdmin();
    const id = (await setBanner(admin, banner()).expect(200)).body.data.value.id;
    await asVisitor(app).post(`/api/v1/me/banner-dismissals/${id}`).expect(401);
    for (const roles of [['member'], ['member', 'curator'], ['member', 'moderator']]) {
      await dismiss(await asMember(roles), id).expect(204);
    }
    await dismiss(admin, id).expect(204);
    expect(await prisma.bannerDismissal.count()).toBe(4);
  });
});
