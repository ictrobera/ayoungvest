import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { searchIndexer } from '../../src/modules/search/index.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { clearCounters } from '../helpers/rate-limit.js';

// PP1.9-S03 (NET-09, SRS §7.2, TRS-02; D-b, A-5): people search with keyword and filters.
const { app, container } = buildTestApp({ jobScope: `test-${randomUUID()}` });
const { prisma } = container;
const indexer = searchIndexer(container);
type Client = Awaited<ReturnType<typeof signInAs>>;
let me: Client;

type Person = {
  name: string;
  visibility?: 'public' | 'members';
  tags?: { kind: 'sector' | 'interest' | 'role' | 'looking_for' | 'can_help_with'; code: string }[];
  skills?: string[];
  languages?: {
    code: string;
    proficiency: 'basic' | 'conversational' | 'fluent' | 'native' | null;
  }[];
  country?: string;
  city?: string;
};
async function person(p: Person) {
  const user = await createVerifiedUser(container, { displayName: p.name });
  await prisma.profile.update({
    where: { userId: user.id },
    data: {
      visibility: p.visibility ?? 'members',
      countryCode: p.country ?? null,
      city: p.city ?? null,
      tags: { create: p.tags ?? [] },
      languages: {
        create: (p.languages ?? []).map((l, position) => ({ ...l, position })),
      },
      skills: {
        create: (p.skills ?? []).map((name, position) => ({
          position,
          skill: {
            connectOrCreate: {
              where: { nameNormalized: name.toLowerCase() },
              create: { id: newId(), name, nameNormalized: name.toLowerCase() },
            },
          },
        })),
      },
    },
  });
  await indexer.index('profile', user.id);
  return user.id;
}
const search = async (query: string, status = 200) =>
  (await me.agent.get(`/api/v1/search/people?${query}`).expect(status)).body;
const names = async (query: string) =>
  (await search(query)).data.data.map((p: { displayName: string }) => p.displayName);

beforeEach(async () => {
  await truncateAll(prisma);
  await clearCounters(container.prisma, 'rl');
  me = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { displayName: 'Me Searcher' }),
  );
  await indexer.index('profile', me.user.id);
});
afterAll(() => container.lifecycle.shutdown());

describe('[NET-09] people search', () => {
  it('members only; an Ethiopic name is found by the name and by its first letter', async () => {
    await asVisitor(app).get('/api/v1/search/people?q=x').expect(401);
    await person({ name: 'ሀና ተስፋዬ' });
    await person({ name: 'Abel Bekele' });
    expect(await names(`q=${encodeURIComponent('ሀና')}`)).toEqual(['ሀና ተስፋዬ']);
    expect(await names(`q=${encodeURIComponent('ሀ')}`)).toEqual(['ሀና ተስፋዬ']);
    expect(await names('q=abe')).toEqual(['Abel Bekele']);
    expect(await names('q=Me')).toEqual([]); // never yourself
  });

  it('word matches come before typo matches (PP1.14-S10, D-605)', async () => {
    await person({ name: 'Tigst Alemu' }); // a typo of the query: found only by similarity
    await person({ name: 'Tigist Alemu' });
    expect(await names(`q=${encodeURIComponent('Tigist Alemu')}`)).toEqual([
      'Tigist Alemu',
      'Tigst Alemu',
    ]);
  });

  it('[TRS-02] nobody in a block with the searcher, in either direction', async () => {
    const blocker = await person({ name: 'Liya Blocker' });
    const blocked = await person({ name: 'Liya Blocked' });
    await person({ name: 'Liya Open' });
    await prisma.block.createMany({
      data: [
        { blockerId: blocker, blockedId: me.user.id, createdAt: new Date() },
        { blockerId: me.user.id, blockedId: blocked, createdAt: new Date() },
      ],
    });
    await container.cache.del(`blocks:${me.user.id}`);
    expect(await names('q=liya')).toEqual(['Liya Open']);
  });

  it('every filter alone and together; UC-02 "looking for a co-founder"', async () => {
    await person({
      name: 'Hanna',
      tags: [
        { kind: 'sector', code: 'agritech' },
        { kind: 'looking_for', code: 'co_founder' },
        { kind: 'role', code: 'founder' },
      ],
      skills: ['Figma'],
      country: 'ET',
      city: 'Addis Ababa',
    });
    await person({
      name: 'Dawit',
      tags: [
        { kind: 'sector', code: 'fintech' },
        { kind: 'can_help_with', code: 'mentoring' },
        { kind: 'interest', code: 'agritech' },
      ],
      skills: ['Python'],
      country: 'KE',
    });
    expect(await names('lookingFor=co_founder')).toEqual(['Hanna']);
    // UC-02 "Open to co-found" (FD-5c): co_founder in looking for, or co_founding in can help with.
    await person({ name: 'Liya', tags: [{ kind: 'can_help_with', code: 'co_founding' }] });
    expect(await names('openToCofound=true').then((n: string[]) => n.sort())).toEqual([
      'Hanna',
      'Liya',
    ]);
    expect(await names('openToCofound=true&sectors=agritech')).toEqual(['Hanna']);
    expect(await names('sectors=agritech')).toEqual(['Hanna']);
    expect(await names('interests=agritech')).toEqual(['Dawit']);
    expect(await names('sectors=agritech,fintech').then((n: string[]) => n.sort())).toEqual([
      'Dawit',
      'Hanna',
    ]);
    expect(await names('roles=founder')).toEqual(['Hanna']);
    expect(await names('canHelpWith=mentoring')).toEqual(['Dawit']);
    expect(await names('skills=figma')).toEqual(['Hanna']);
    expect(await names('country=KE')).toEqual(['Dawit']);
    expect(await names('city=addis%20ababa')).toEqual(['Hanna']);
    expect(await names('sectors=agritech&country=KE')).toEqual([]);
    const result = (await search('skills=Figma')).data.data[0];
    expect(result).toMatchObject({
      matchedSkills: ['Figma'],
      countryCode: 'ET',
      city: 'Addis Ababa',
    });
    expect(result).not.toHaveProperty('email');
  });

  it('a language minimum level excludes lower and unstated levels', async () => {
    await person({ name: 'Fluent', languages: [{ code: 'am', proficiency: 'fluent' }] });
    await person({ name: 'Basic', languages: [{ code: 'am', proficiency: 'basic' }] });
    await person({ name: 'Unstated', languages: [{ code: 'am', proficiency: null }] });
    expect((await names('languages=am')).sort()).toEqual(['Basic', 'Fluent', 'Unstated']);
    expect(await names('languages=am&languageMinLevel=conversational')).toEqual(['Fluent']);
    const first = (await search('languages=am&languageMinLevel=fluent')).data.data[0];
    expect(first.languages).toEqual([{ code: 'am', proficiency: 'fluent' }]);
  });

  it('checks: unknown codes and a minimum without a language are refused', async () => {
    expect((await search('sectors=nope', 422)).error.code).toBe('VALIDATION_FAILED');
    await search('languageMinLevel=fluent', 422);
    await search('page=26', 422);
  });

  it('[A-5] 20 a page; more than 500 results read "500+"', async () => {
    const now = new Date();
    const ids = Array.from({ length: 505 }, () => newId());
    await prisma.user.createMany({
      data: ids.map((id, i) => ({
        id,
        email: `bulk${i}@example.com`,
        emailNormalized: `bulk${i}@example.com`,
        emailVerifiedAt: now,
      })),
    });
    await prisma.profile.createMany({
      data: ids.map((id, i) => ({ userId: id, displayName: `Bulk ${i}`, visibility: 'members' })),
    });
    await indexer.reindex('profile');
    const first = (await search('q=bulk')).data;
    expect(first).toMatchObject({ total: '500+', page: 1 });
    expect(first.data).toHaveLength(20);
    const last = (await search('q=bulk&page=25')).data;
    expect(last.data).toHaveLength(20);
  }, 60_000);
});
