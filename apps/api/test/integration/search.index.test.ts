import { randomUUID } from 'node:crypto';

import { normalizeSearchText } from '@ayoungvest/shared';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { Prisma } from '../../src/generated/prisma/client.js';
import { keywordSql, searchIndexer } from '../../src/modules/search/index.js';
import { reindexSearch } from '../../src/scripts/search-reindex.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser } from '../helpers/auth.js';
import { isMysql, truncateAll } from '../helpers/db.js';

// PP1.9-S01 (NET-09, PRJ-09, SRS §7.2; D-f): the search index, in PostgreSQL with pg_trgm and in
// MySQL with its FULLTEXT ngram indexes (PP1.14-Y3).
const { container } = buildTestApp({ jobScope: `test-${randomUUID()}` });
const { prisma } = container;
const indexer = searchIndexer(container);

const row = async (type: 'profile' | 'project', id: string) =>
  (await prisma.searchDocument.findUnique({
    where: { entityType_entityId: { entityType: type, entityId: id } },
    select: { audience: true, publicText: true, memberText: true, archived: true },
  })) ?? undefined;
/** Whether a word is found the way S03/S04 search: full text first, trigram for parts. */
const finds = async (column: 'public' | 'member', word: string) => {
  const q = normalizeSearchText(word);
  const text = column === 'public' ? Prisma.sql`public_text` : Prisma.sql`member_text`;
  const rows = isMysql()
    ? await prisma.$queryRaw<{ id: string }[]>`SELECT entity_id AS id FROM search_documents
        WHERE ${keywordSql(q, text)!.matches}`
    : column === 'public'
      ? await prisma.$queryRaw<{ id: string }[]>`SELECT entity_id AS id FROM search_documents
          WHERE tsv_public @@ plainto_tsquery('simple', ${q}) OR public_text ILIKE ${`%${q}%`}`
      : await prisma.$queryRaw<{ id: string }[]>`SELECT entity_id AS id FROM search_documents
          WHERE tsv_member @@ plainto_tsquery('simple', ${q}) OR member_text ILIKE ${`%${q}%`}`;
  return rows.map((r) => r.id);
};
async function project(ownerId: string, visibility: 'public_summary' | 'members' | 'private') {
  const id = randomUUID();
  await prisma.project.create({
    data: {
      id,
      ownerId,
      title: 'Soil sensors',
      summary: 'Cheap moisture sensors.',
      problem: 'Farmers overwater their fields',
      evidence: 'Secret pilot numbers',
      type: 'startup',
      stage: 'idea',
      primarySector: 'agritech',
      status: 'published',
      visibility,
      publishedAt: new Date(),
      lastActivityAt: new Date(),
      createdAt: new Date(),
      members: { create: { userId: ownerId, permission: 'owner', joinedAt: new Date() } },
    },
  });
  return id;
}

beforeEach(() => truncateAll(prisma));
afterAll(() => container.lifecycle.shutdown());

describe('[NET-09] profiles in the index', () => {
  it('a public Ethiopic name is found by the word and by its first letter', async () => {
    const user = await createVerifiedUser(container, { displayName: 'ሀና ተስፋዬ' });
    await prisma.profile.update({ where: { userId: user.id }, data: { visibility: 'public' } });
    expect(await indexer.index('profile', user.id)).toBe(true);
    expect(await row('profile', user.id)).toMatchObject({ audience: 'public' });
    expect(await finds('public', 'ሀና')).toEqual([user.id]);
    expect(await finds('public', 'ሀ')).toEqual([user.id]);
  });

  it('members-only: members find it, visitors don’t; a suspended account leaves the index', async () => {
    const user = await createVerifiedUser(container, { displayName: 'Abel Bekele' });
    await prisma.profile.update({ where: { userId: user.id }, data: { visibility: 'members' } });
    await indexer.index('profile', user.id);
    expect(await finds('public', 'abel')).toEqual([]);
    expect(await finds('member', 'abel')).toEqual([user.id]);
    await prisma.user.update({ where: { id: user.id }, data: { status: 'suspended' } });
    expect(await indexer.index('profile', user.id)).toBe(false);
    expect(await row('profile', user.id)).toBeUndefined();
  });
});

describe('[PRJ-09] projects in the index', () => {
  it('visitors never match hidden fields; evidence is never indexed; private leaves the index', async () => {
    const owner = await createVerifiedUser(container);
    const id = await project(owner.id, 'public_summary');
    await indexer.index('project', id);
    expect(await finds('public', 'sensors')).toEqual([id]);
    expect(await finds('public', 'overwater')).toEqual([]);
    expect(await finds('member', 'overwater')).toEqual([id]);
    expect(await finds('member', 'secret pilot')).toEqual([]);
    await prisma.project.update({ where: { id }, data: { visibility: 'private' } });
    await indexer.index('project', id);
    expect(await row('project', id)).toBeUndefined();
  });

  it('the reindex command rebuilds every document, and running it again changes nothing', async () => {
    const owner = await createVerifiedUser(container, { displayName: 'Liya' });
    await prisma.profile.update({ where: { userId: owner.id }, data: { visibility: 'public' } });
    const open = await project(owner.id, 'public_summary');
    const members = await project(owner.id, 'members');
    await project(owner.id, 'private');
    const result = await reindexSearch(container, []);
    expect(result).toBe('Reindexed 1 profile(s) and 3 project(s).');
    const count = async () =>
      Number(
        (await prisma.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM search_documents`)[0]!.n,
      );
    expect(await count()).toBe(3);
    expect(await row('project', members)).toMatchObject({ audience: 'members', publicText: '' });
    expect(await row('project', open)).toMatchObject({ audience: 'public' });
    await reindexSearch(container, ['--entity', 'project']);
    expect(await count()).toBe(3);
  });
});
