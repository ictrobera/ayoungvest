import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { searchIndexer } from '../../src/modules/search/index.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { clearCounters } from '../helpers/rate-limit.js';

// PP1.9-S06 (PRJ-09, PRJ-06; D-b, D-c, D-f, A-5): project search for members and visitors.
const { app, container } = buildTestApp({ jobScope: `test-${randomUUID()}` });
const { prisma } = container;
const indexer = searchIndexer(container);
type Client = Awaited<ReturnType<typeof signInAs>>;
let me: Client;
let ownerId: string;

type P = {
  title: string;
  visibility?: 'public_summary' | 'members' | 'invited' | 'private';
  status?: 'published' | 'archived' | 'draft';
  type?: string;
  stage?: string;
  primarySector?: string;
  extraSectors?: string[];
  supportNeeded?: string[];
  skills?: string[];
  problem?: string;
  country?: string;
  city?: string;
  followers?: number;
  daysAgo?: number;
  owner?: string;
};
async function project(p: P) {
  const id = randomUUID();
  const at = new Date(Date.now() - (p.daysAgo ?? 0) * 86_400_000);
  const owner = p.owner ?? ownerId;
  await prisma.project.create({
    data: {
      id,
      ownerId: owner,
      title: p.title,
      summary: `${p.title} summary.`,
      problem: p.problem ?? null,
      type: p.type ?? 'startup',
      stage: p.stage ?? 'idea',
      primarySector: p.primarySector ?? 'agritech',
      status: p.status ?? 'published',
      visibility: p.visibility ?? 'public_summary',
      countryCode: p.country ?? null,
      city: p.city ?? null,
      followersCount: p.followers ?? 0,
      publishedAt: at,
      lastActivityAt: at,
      createdAt: at,
      members: { create: { userId: owner, permission: 'owner', joinedAt: at } },
      tags: {
        create: [
          ...(p.extraSectors ?? []).map((code) => ({ kind: 'sector' as const, code })),
          ...(p.supportNeeded ?? []).map((code) => ({ kind: 'support_needed' as const, code })),
        ],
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
  await indexer.index('project', id);
  return id;
}
type Result = {
  title: string;
  owner?: unknown;
  followersCount?: number;
  snippet?: { field: string; text: string };
  archived: boolean;
};
const asMember = async (query: string, status = 200) =>
  (await me.agent.get(`/api/v1/search/projects?${query}`).expect(status)).body;
const asGuest = async (query: string) =>
  (await asVisitor(app).get(`/api/v1/search/projects?${query}`).expect(200)).body.data;
const titles = (body: { data: Result[] }) => body.data.map((r) => r.title);

beforeEach(async () => {
  await truncateAll(prisma);
  await clearCounters(container.prisma, 'rl');
  me = await signInAs(app, container, await createVerifiedUser(container));
  ownerId = (await createVerifiedUser(container, { displayName: 'Hanna Owner' })).id;
});
afterAll(() => container.lifecycle.shutdown());

describe('[PRJ-06] no leaks', () => {
  it('visitors: Public summary only, summary fields only, never matched on hidden text', async () => {
    await project({ title: 'Open sensors', problem: 'Farmers overwater' });
    await project({ title: 'Members sensors', visibility: 'members' });
    await project({ title: 'Invited sensors', visibility: 'invited' });
    await project({ title: 'Private sensors', visibility: 'private' });
    await project({ title: 'Draft sensors', status: 'draft' });
    const guest = await asGuest('q=sensors');
    expect(titles(guest)).toEqual(['Open sensors']);
    expect(guest.data[0]).not.toHaveProperty('owner');
    expect(guest.data[0]).not.toHaveProperty('followersCount');
    expect(guest.data[0]).not.toHaveProperty('snippet');
    expect(titles(await asGuest('q=overwater'))).toEqual([]);

    const member = (await asMember('q=sensors')).data;
    expect(titles(member).sort()).toEqual(['Members sensors', 'Open sensors']);
    const hit = (await asMember('q=overwater')).data.data[0];
    expect(hit).toMatchObject({
      title: 'Open sensors',
      owner: { displayName: 'Hanna Owner' },
      snippet: { field: 'problem', text: 'Farmers overwater' },
    });
  });

  it('[TRS-02] a member never finds a project whose owner is in a block with them', async () => {
    await project({ title: 'Blocked owner project' });
    await prisma.block.create({
      data: { blockerId: ownerId, blockedId: me.user.id, createdAt: new Date() },
    });
    await container.cache.del(`blocks:${me.user.id}`);
    expect(titles((await asMember('q=blocked')).data)).toEqual([]);
    expect(titles(await asGuest('q=blocked'))).toEqual(['Blocked owner project']);
  });

  it('[D-c] archived only with "Include archived", marked archived', async () => {
    await project({ title: 'Old sensors', status: 'archived' });
    expect(titles((await asMember('q=old')).data)).toEqual([]);
    const shown = (await asMember('q=old&includeArchived=true')).data.data;
    expect(shown).toMatchObject([{ title: 'Old sensors', archived: true }]);
  });
});

describe('[PRJ-09] filters and sorts', () => {
  it('each filter, sectors including extra sectors', async () => {
    await project({
      title: 'Alpha',
      type: 'research',
      stage: 'prototype',
      extraSectors: ['climate'],
      supportNeeded: ['mentor'],
      skills: ['Python'],
      country: 'ET',
      city: 'Hawassa',
    });
    await project({ title: 'Beta', primarySector: 'fintech' });
    expect(titles((await asMember('types=research')).data)).toEqual(['Alpha']);
    expect(titles((await asMember('stages=prototype')).data)).toEqual(['Alpha']);
    expect(titles((await asMember('sectors=climate')).data)).toEqual(['Alpha']);
    expect(titles((await asMember('sectors=fintech')).data)).toEqual(['Beta']);
    expect(titles((await asMember('supportNeeded=mentor')).data)).toEqual(['Alpha']);
    expect(titles((await asMember('skills=python')).data)).toEqual(['Alpha']);
    expect(titles((await asMember('country=ET&city=hawassa')).data)).toEqual(['Alpha']);
    await asMember('types=nope', 422);
  });

  it('an Ethiopic title is found by the word and by its first letter, by members and visitors', async () => {
    // The same test string as the people search test (search.people.test.ts).
    await project({ title: 'ሀና ተስፋዬ' });
    await project({ title: 'Abel farm' });
    for (const q of ['ሀና', 'ሀ']) {
      expect(titles((await asMember(`q=${encodeURIComponent(q)}`)).data)).toEqual(['ሀና ተስፋዬ']);
      expect(titles(await asGuest(`q=${encodeURIComponent(q)}`))).toEqual(['ሀና ተስፋዬ']);
    }
  });

  it('long text is indexed whole; a hyphenated word is found by each part (PP1.14-Y3)', async () => {
    await project({ title: 'E-commerce hub', problem: `${'Farmers sell late. '.repeat(20)}zebra` });
    await project({ title: 'Cattle market' });
    expect(titles((await asMember('q=zebra')).data)).toEqual(['E-commerce hub']);
    for (const q of ['commerce', 'e-commerce']) {
      expect(titles((await asMember(`q=${q}`)).data)).toEqual(['E-commerce hub']);
    }
  });

  it('newest, most active and most followed page by cursor; relevance by page', async () => {
    for (let i = 0; i < 22; i++) await project({ title: `P${i}`, followers: i, daysAgo: i });
    const first = (await asMember('sort=followed')).data;
    expect(first.data).toHaveLength(20);
    expect(first.data[0].title).toBe('P21');
    expect(first.page).toBeNull();
    const second = (await asMember(`sort=followed&cursor=${encodeURIComponent(first.nextCursor)}`))
      .data;
    expect(titles(second)).toEqual(['P1', 'P0']);
    expect(second.nextCursor).toBeNull();
    expect(titles((await asMember('sort=newest')).data).slice(0, 2)).toEqual(['P0', 'P1']);
    expect(titles((await asMember('sort=active')).data).slice(0, 2)).toEqual(['P0', 'P1']);
    const relevance = (await asMember('q=p1')).data;
    expect(relevance).toMatchObject({ page: 1, nextCursor: null });
    expect(relevance.total).toBeGreaterThan(0);
    await asMember('sort=newest&cursor=nonsense', 422);
  });
});
