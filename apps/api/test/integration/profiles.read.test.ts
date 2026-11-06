import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs, type TestUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.3-S03 (PRF-01, PRF-06, ACC-07): reading profiles, onboarding completion and skill
// suggestions. Hidden profiles are 404 with no fields; nothing but a public profile is indexable.
const { app, container } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;

let owner: TestUser;
const url = (id = owner.id) => `/api/v1/profiles/${id}`;
const setVisibility = (visibility: 'public' | 'members') =>
  prisma.profile.update({ where: { userId: owner.id }, data: { visibility } });

const OWNER_ONLY = ['visibility', 'onboardingCompleted'];

beforeEach(async () => {
  await truncateAll(prisma);
  owner = await createVerifiedUser(container, { displayName: 'Tigist Bekele' });
  await prisma.profile.update({
    where: { userId: owner.id },
    data: {
      headline: 'Agritech founder',
      avatarKey: 'avatars/a.webp',
      tags: {
        create: [
          { kind: 'looking_for', code: 'co_founder' },
          { kind: 'sector', code: 'agritech' },
        ],
      },
      languages: {
        create: [
          { code: 'om', proficiency: 'fluent', position: 1 },
          { code: 'am', proficiency: 'native', position: 0 },
        ],
      },
      links: { create: [{ id: newId(), label: 'Site', url: 'https://example.com', position: 0 }] },
    },
  });
});
afterAll(() => prisma.$disconnect());

describe('GET /profiles/:userId (PRF-06)', () => {
  it('a visitor gets 404 with no fields for a members-only profile', async () => {
    const res = await asVisitor(app).get(url()).expect(404);
    expect(res.body.error.code).toBe('PROFILE_NOT_FOUND');
    expect(res.body.data).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain('Tigist');
  });

  it('a member gets it, marked noindex, without owner-only fields', async () => {
    const member = await signInAs(app, container, await createVerifiedUser(container));
    const res = await member.agent.get(url()).expect(200);
    expect(res.headers['x-robots-tag']).toBe('noindex');
    expect(res.body.data).toMatchObject({
      userId: owner.id,
      displayName: 'Tigist Bekele',
      headline: 'Agritech founder',
      avatarUrl: container.storage.publicUrl('avatars/a.webp'),
      tags: {
        lookingFor: ['co_founder'],
        sector: ['agritech'],
        role: [],
        interest: [],
        canHelpWith: [],
      },
      languages: [
        { code: 'am', proficiency: 'native' },
        { code: 'om', proficiency: 'fluent' },
      ],
      links: [{ label: 'Site', url: 'https://example.com' }],
      projects: [],
    });
    for (const key of OWNER_ONLY) expect(res.body.data).not.toHaveProperty(key);
  });

  it('a visitor gets a public profile, indexable', async () => {
    await setVisibility('public');
    const res = await asVisitor(app).get(url()).expect(200);
    expect(res.headers['x-robots-tag']).toBeUndefined();
    expect(Object.keys(res.body.data).sort()).toEqual(
      [
        'avatarUrl',
        'bio',
        'city',
        'countryCode',
        'displayName',
        'educations',
        'experiences',
        'headline',
        'languages',
        'links',
        'projects',
        'publications',
        'skills',
        'statusLine',
        'tags',
        'userId',
      ].sort(),
    );
  });

  it('the owner sees visibility and onboarding state', async () => {
    const self = await signInAs(app, container, owner);
    const res = await self.agent.get(url()).expect(200);
    expect(res.body.data).toMatchObject({ visibility: 'members', onboardingCompleted: false });
  });

  it.each(['suspended', 'banned'] as const)(
    'a %s owner is 404 even when public',
    async (status) => {
      await setVisibility('public');
      await prisma.user.update({ where: { id: owner.id }, data: { status } });
      const member = await signInAs(app, container, await createVerifiedUser(container));
      await asVisitor(app).get(url()).expect(404);
      await member.agent.get(url()).expect(404);
    },
  );

  it('an unknown id or a non-UUID is 404 (D-257 A-3)', async () => {
    await asVisitor(app).get(url(randomUUID())).expect(404);
    const res = await asVisitor(app).get('/api/v1/profiles/tigist').expect(404);
    expect(res.body.error.code).toBe('PROFILE_NOT_FOUND');
  });
});

describe('GET /me/profile', () => {
  it('[SEC-01] visitors get 401', async () => {
    await asVisitor(app).get('/api/v1/me/profile').expect(401);
  });

  it('returns the own profile with owner fields, never indexable', async () => {
    await setVisibility('public');
    const self = await signInAs(app, container, owner);
    const res = await self.agent.get('/api/v1/me/profile').expect(200);
    expect(res.headers['x-robots-tag']).toBe('noindex');
    expect(res.body.data).toMatchObject({ userId: owner.id, visibility: 'public' });
  });
});

describe('POST /me/onboarding/complete (ACC-07)', () => {
  const complete = (client: Awaited<ReturnType<typeof signInAs>>) =>
    client.agent.post('/api/v1/me/onboarding/complete').set('X-CSRF-Token', client.csrf);

  it('completes with nothing filled in, once; fields stay editable', async () => {
    const self = await signInAs(app, container, owner);
    await complete(self).expect(204);
    const first = await prisma.profile.findUniqueOrThrow({ where: { userId: owner.id } });
    expect(first.onboardingCompletedAt).not.toBeNull();
    await complete(self).expect(204);
    const second = await prisma.profile.findUniqueOrThrow({ where: { userId: owner.id } });
    expect(second.onboardingCompletedAt).toEqual(first.onboardingCompletedAt);
    const me = await self.agent.get('/api/v1/me/profile').expect(200);
    expect(me.body.data.onboardingCompleted).toBe(true);
  });

  it('[SEC-01] visitors 401; without CSRF 403; unverified 403', async () => {
    await asVisitor(app).post('/api/v1/me/onboarding/complete').expect(401);
    const self = await signInAs(app, container, owner);
    const noCsrf = await self.agent.post('/api/v1/me/onboarding/complete').expect(403);
    expect(noCsrf.body.error.code).toBe('CSRF_INVALID');
    const unverified = await signInAs(
      app,
      container,
      await createVerifiedUser(container, { verified: false }),
    );
    const res = await complete(unverified).expect(403);
    expect(res.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  });
});

describe('GET /skills', () => {
  it('suggests up to 10 skills by normalized prefix', async () => {
    const names = [
      'Design',
      'Design thinking',
      'UX Design',
      'ዲዛይን',
      ...Array.from({ length: 12 }, (_, i) => `Des ${String(i).padStart(2, '0')}`),
    ];
    await prisma.skill.createMany({
      data: names.map((name) => ({
        id: newId(),
        name,
        nameNormalized: name.normalize('NFKC').toLowerCase(),
      })),
    });
    const member = await signInAs(app, container, owner);
    const res = await member.agent.get('/api/v1/skills').query({ q: '  DESIGN ' }).expect(200);
    expect(res.body.data).toEqual(['Design', 'Design thinking']);
    const many = await member.agent.get('/api/v1/skills').query({ q: 'des' }).expect(200);
    expect(many.body.data).toHaveLength(10);
    const ethiopic = await member.agent.get('/api/v1/skills').query({ q: 'ዲዛ' }).expect(200);
    expect(ethiopic.body.data).toEqual(['ዲዛይን']);
    await asVisitor(app).get('/api/v1/skills').query({ q: 'des' }).expect(401);
  });
});
