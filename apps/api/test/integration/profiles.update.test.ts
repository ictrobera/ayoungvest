import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs, type TestUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.3-S04 (PRF-01, PRF-06, LEG-01, L10N-01): editing one's profile, visibility consent, the
// count caps (D-i) and the preferences in the session.
const { app, container, clock } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;

let owner: TestUser;
let client: Awaited<ReturnType<typeof signInAs>>;
const patch = (body: unknown) =>
  client.agent.patch('/api/v1/me/profile').set('X-CSRF-Token', client.csrf).send(body);
const settings = (body: unknown) =>
  client.agent.patch('/api/v1/me/settings').set('X-CSRF-Token', client.csrf).send(body);
const fieldErrors = (res: {
  body: { error: { details: { fieldErrors: Record<string, string[]> } } };
}) => res.body.error.details.fieldErrors;
const many = (n: number, make: (i: number) => unknown) =>
  Array.from({ length: n }, (_, i) => make(i));

beforeEach(async () => {
  await truncateAll(prisma);
  owner = await createVerifiedUser(container, { displayName: 'Tigist Bekele' });
  client = await signInAs(app, container, owner);
});
afterAll(() => prisma.$disconnect());

describe('PATCH /me/profile', () => {
  it('[SEC-01] visitors 401; without CSRF 403', async () => {
    await asVisitor(app).patch('/api/v1/me/profile').send({ headline: 'x' }).expect(401);
    const res = await client.agent.patch('/api/v1/me/profile').send({ headline: 'x' }).expect(403);
    expect(res.body.error.code).toBe('CSRF_INVALID');
  });

  it('saves the fields given and leaves the rest; an empty text clears it', async () => {
    await patch({
      headline: 'Agritech founder',
      bio: 'Soil sensors.',
      countryCode: 'ET',
      city: 'Adama',
    }).expect(200);
    const res = await patch({ headline: '   ', city: 'Hawassa' }).expect(200);
    expect(res.body.data).toMatchObject({
      displayName: 'Tigist Bekele',
      headline: null,
      bio: 'Soil sensors.',
      countryCode: 'ET',
      city: 'Hawassa',
    });
    expect(res.headers['x-robots-tag']).toBe('noindex');
  });

  it('replaces only the tag kinds given; interests take sector codes (Q-6)', async () => {
    await patch({
      tags: { role: ['founder'], sector: ['agritech', 'agritech', 'fintech'] },
    }).expect(200);
    const res = await patch({ tags: { sector: [], interest: ['climate'] } }).expect(200);
    expect(res.body.data.tags).toEqual({
      role: ['founder'],
      sector: [],
      interest: ['climate'],
      lookingFor: [],
      canHelpWith: [],
    });
    const bad = await patch({ tags: { interest: ['founder'], lookingFor: ['nothing'] } }).expect(
      422,
    );
    expect(fieldErrors(bad)).toMatchObject({
      'tags.interest.0': ['VOCAB_INVALID'],
      'tags.lookingFor.0': ['VOCAB_INVALID'],
    });
  });

  it('saves languages in order with proficiency; rejects unknown codes', async () => {
    const res = await patch({
      languages: [
        { code: 'am', proficiency: 'native' },
        { code: 'sid' },
        { code: 'am', proficiency: 'basic' },
      ],
    }).expect(200);
    expect(res.body.data.languages).toEqual([
      { code: 'am', proficiency: 'native' },
      { code: 'sid', proficiency: null },
    ]);
    const bad = await patch({ languages: [{ code: 'gurage' }, { code: 'AM' }] }).expect(422);
    expect(Object.keys(fieldErrors(bad))).toEqual(['languages.0.code', 'languages.1.code']);
  });

  it('normalizes skills into one shared entry each and keeps Ethiopic', async () => {
    const res = await patch({ skills: [' Design  ', 'design', 'ዲዛይን', 'UX   research'] }).expect(
      200,
    );
    expect(res.body.data.skills).toEqual(['Design', 'ዲዛይን', 'UX research']);
    const other = await signInAs(app, container, await createVerifiedUser(container));
    await other.agent
      .patch('/api/v1/me/profile')
      .set('X-CSRF-Token', other.csrf)
      .send({ skills: ['DESIGN'] })
      .expect(200);
    expect(await prisma.skill.count()).toBe(3);
  });

  it('accepts http(s) links only', async () => {
    await patch({ links: [{ label: 'Site', url: 'https://example.com/a?b=1' }] }).expect(200);
    const bad = await patch({
      links: [
        { label: 'Bad', url: 'javascript:alert(1)' },
        { label: 'Bad', url: 'ftp://example.com' },
        { label: '', url: 'http://example.com' },
      ],
    }).expect(422);
    expect(fieldErrors(bad)).toMatchObject({
      'links.0.url': ['URL_INVALID'],
      'links.1.url': ['URL_INVALID'],
      'links.2.label': ['REQUIRED'],
    });
  });

  it('[PRF-01] a 2,001-character bio → 422', async () => {
    const res = await patch({ bio: 'x'.repeat(2_001) }).expect(422);
    expect(fieldErrors(res).bio).toEqual(['TOO_LONG']);
    await patch({ bio: 'x'.repeat(2_000) }).expect(200);
  });

  it.each([
    ['skills', { skills: many(31, (i) => `skill ${i}`) }, 'limit:skills:30'],
    [
      'languages',
      {
        languages: many(16, (i) => ({
          code: [
            'am',
            'om',
            'ti',
            'so',
            'aa',
            'sid',
            'wal',
            'en',
            'ar',
            'fr',
            'sw',
            'de',
            'es',
            'it',
            'pt',
            'zh',
          ][i],
        })),
      },
      'limit:languages:15',
    ],
    ['tags.lookingFor', { tags: { lookingFor: many(16, () => 'mentor') } }, 'limit:tags:15'],
    [
      'links',
      { links: many(11, (i) => ({ label: `L${i}`, url: `https://example.com/${i}` })) },
      'limit:links:10',
    ],
  ])('one over the %s cap → 422 with the limit key (D-i)', async (field, body, key) => {
    const res = await patch(body).expect(422);
    expect(fieldErrors(res)[field]).toEqual([key]);
  });

  it('rejects unknown fields', async () => {
    await patch({ visibility: 'members', avatarKey: 'x' }).expect(422);
  });

  it('records each visibility change as consent and keeps the history (LEG-01, D-257 A-2)', async () => {
    await patch({ visibility: 'public' }).expect(200);
    clock.advance(60_000);
    await patch({ visibility: 'public' }).expect(200); // no change, no row
    await patch({ visibility: 'members' }).expect(200);
    const rows = await prisma.consent.findMany({
      where: { userId: owner.id, kind: 'profile_visibility' },
      orderBy: { grantedAt: 'asc' },
    });
    expect(rows.map((r) => [r.documentVersion, r.withdrawnAt === null])).toEqual([
      ['public', false],
      ['members', true],
    ]);
    const me = await client.agent.get('/api/v1/me/profile').expect(200);
    expect(me.body.data.visibility).toBe('members');
  });

  it('the onboarding step confirms an unchanged choice as consent; without visibility → 422 (D-263)', async () => {
    const outboxBefore = await prisma.outboxEvent.count({
      where: { type: 'ProfileVisibilityChanged' },
    });
    await patch({ visibility: 'members', confirmVisibility: true }).expect(200);
    const rows = await prisma.consent.findMany({
      where: { userId: owner.id, kind: 'profile_visibility' },
    });
    expect(rows.map((r) => [r.documentVersion, r.withdrawnAt])).toEqual([['members', null]]);
    // Nothing changed, so nothing to invalidate.
    expect(await prisma.outboxEvent.count({ where: { type: 'ProfileVisibilityChanged' } })).toBe(
      outboxBefore,
    );
    const res = await patch({ confirmVisibility: true }).expect(422);
    expect(fieldErrors(res).visibility).toEqual(['REQUIRED']);
    await patch({ visibility: 'members', confirmVisibility: false }).expect(422);
  });
});

describe('PATCH /me/settings and the session (L10N-01, D-h, D-257 A-9)', () => {
  it('saves calendar and theme and returns them in the session', async () => {
    const res = await settings({ calendar: 'ethiopian', theme: 'dark' }).expect(200);
    expect(res.body.data).toMatchObject({ calendar: 'ethiopian', theme: 'dark', locale: 'en' });
    const session = await client.agent.get('/api/v1/auth/session').expect(200);
    expect(session.body.data.user).toMatchObject({
      calendar: 'ethiopian',
      theme: 'dark',
      onboardingCompleted: false,
    });
  });

  it('only enabled interface languages; [SEC-01] visitors 401', async () => {
    const res = await settings({ locale: 'am' }).expect(422);
    expect(Object.keys(fieldErrors(res))).toEqual(['locale']);
    await asVisitor(app).patch('/api/v1/me/settings').send({ theme: 'dark' }).expect(401);
  });

  it('the session reports onboarding as done once completed', async () => {
    await client.agent
      .post('/api/v1/me/onboarding/complete')
      .set('X-CSRF-Token', client.csrf)
      .expect(204);
    const session = await client.agent.get('/api/v1/auth/session').expect(200);
    expect(session.body.data.user.onboardingCompleted).toBe(true);
  });
});
