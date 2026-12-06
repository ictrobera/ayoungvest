import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { forbiddenKeys } from '../../src/modules/projects/index.js';
import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { clearCacheEntries } from '../helpers/rate-limit.js';

// PP1.6-S03 (PRJ-01, PRJ-06, PRJ-14, PRJ-15, NET-04, D-b, D-299 A-5): creating drafts, the view
// each viewer gets, the identical visitor answer, My projects, and following projects.
const { app, container } = buildTestApp({ jobScope: `test-${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let owner: Client;
let member: Client;

const draft = {
  title: 'Soil sensors',
  summary: 'Low-cost soil moisture sensors for smallholder farms.',
  type: 'startup',
  stage: 'prototype',
  primarySector: 'agritech',
};
const create = (client: Client, body: object = draft) =>
  client.agent.post('/api/v1/projects').set('X-CSRF-Token', client.csrf).send(body);
const publish = (id: string, visibility: string) =>
  prisma.project.update({
    where: { id },
    data: { status: 'published', visibility, publishedAt: new Date() },
  });
const withoutRequestId = (body: { error?: { requestId?: string } }) => ({
  ...body,
  error: { ...body.error, requestId: 'x' },
});

beforeEach(async () => {
  await truncateAll(prisma);
  await clearCacheEntries(container.prisma, 'blocks:');
  owner = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { displayName: 'Hanna' }),
  );
  member = await signInAs(app, container, await createVerifiedUser(container));
});
afterAll(() => container.lifecycle.shutdown());

describe('[PRJ-01] creating a project', () => {
  it('makes a private draft the owner can read and edit', async () => {
    const res = await create(owner).expect(201);
    expect(res.body.data).toMatchObject({
      access: 'full',
      status: 'draft',
      visibility: 'private',
      title: 'Soil sensors',
      owner: { id: owner.user.id, displayName: 'Hanna' },
      sectionVersions: { basics: 0, details: 0, location: 0, tags: 0, skills: 0, links: 0 },
    });
    const { id } = res.body.data;
    const read = await owner.agent.get(`/api/v1/projects/${id}`).expect(200);
    expect(read.headers['x-robots-tag']).toBe('noindex');
    expect(
      await prisma.projectRevision.count({ where: { projectId: id, section: 'create' } }),
    ).toBe(1);
  });

  it('refuses unverified members, missing fields and badge or price fields', async () => {
    const unverified = await signInAs(
      app,
      container,
      await createVerifiedUser(container, { verified: false }),
    );
    await create(unverified).expect(403);
    await create(owner, { ...draft, stage: undefined }).expect(422);
    await create(owner, { ...draft, price: 100 }).expect(422);
  });
});

describe('[PRJ-06] who sees what', () => {
  it('a draft is not found for anyone else; visitors get one identical answer (A-5)', async () => {
    const { id } = (await create(owner).expect(201)).body.data;
    await member.agent.get(`/api/v1/projects/${id}`).expect(404);
    const answers = await Promise.all(
      [id, randomUUID(), 'not-a-uuid'].map((x) => asVisitor(app).get(`/api/v1/projects/${x}`)),
    );
    expect(answers.map((r) => r.status)).toEqual([404, 404, 404]);
    expect(new Set(answers.map((r) => JSON.stringify(withoutRequestId(r.body)))).size).toBe(1);
  });

  it('members-only, invited and private: visitors 404; members full or 403 with nothing', async () => {
    const { id } = (await create(owner).expect(201)).body.data;
    await publish(id, 'members');
    expect((await member.agent.get(`/api/v1/projects/${id}`).expect(200)).body.data.access).toBe(
      'full',
    );
    await asVisitor(app).get(`/api/v1/projects/${id}`).expect(404);
    for (const level of ['invited', 'private']) {
      await publish(id, level);
      const res = await member.agent.get(`/api/v1/projects/${id}`).expect(403);
      expect(res.body.error.code).toBe('PROJECT_PRIVATE');
      expect(JSON.stringify(res.body)).not.toContain('Soil sensors');
    }
  });

  it('public summary: visitors get the summary (indexable), members the full project', async () => {
    const { id } = (await create(owner).expect(201)).body.data;
    await publish(id, 'public_summary');
    const visitor = await asVisitor(app).get(`/api/v1/projects/${id}`).expect(200);
    expect(visitor.body.data.access).toBe('summary');
    expect(visitor.body.data.problem).toBeUndefined();
    expect(visitor.headers['x-robots-tag']).toBeUndefined();
    const full = (await member.agent.get(`/api/v1/projects/${id}`).expect(200)).body.data;
    expect(full).toMatchObject({ access: 'full', visibility: 'public_summary' });
    expect(full.sectionVersions).toBeUndefined(); // editors only
    // [PRJ-14, PRJ-15] no badge, price, share or invest fields in any answer.
    expect(forbiddenKeys(visitor.body)).toEqual([]);
    expect(forbiddenKeys(full)).toEqual([]);
  });

  it('blocked people and deleted projects: not found', async () => {
    const { id } = (await create(owner).expect(201)).body.data;
    await publish(id, 'members');
    await owner.agent
      .put(`/api/v1/blocks/${member.user.id}`)
      .set('X-CSRF-Token', owner.csrf)
      .expect(204);
    await member.agent.get(`/api/v1/projects/${id}`).expect(404);
    await prisma.project.update({ where: { id }, data: { deletedAt: new Date() } });
    await owner.agent.get(`/api/v1/projects/${id}`).expect(404);
  });
});

describe('My projects and following', () => {
  it("lists my drafts and deleted ones (flagged), not others'", async () => {
    const mine = (await create(owner).expect(201)).body.data.id;
    const gone = (await create(owner, { ...draft, title: 'Old idea' }).expect(201)).body.data.id;
    await create(member, { ...draft, title: 'Theirs' }).expect(201);
    await prisma.project.update({ where: { id: gone }, data: { deletedAt: new Date() } });
    const list = (await owner.agent.get('/api/v1/me/projects').expect(200)).body.data;
    expect(list.map((p: { id: string; deleted: boolean }) => [p.id, p.deleted]).sort()).toEqual(
      [
        [mine, false],
        [gone, true],
      ].sort(),
    );
    await asVisitor(app).get('/api/v1/me/projects').expect(401);
  });

  it('[NET-04] members follow projects they can see, not others', async () => {
    const { id } = (await create(owner).expect(201)).body.data;
    const follow = () =>
      member.agent.put(`/api/v1/follows/project/${id}`).set('X-CSRF-Token', member.csrf);
    await follow().expect(404); // a draft
    await publish(id, 'members');
    const following = async () =>
      (await member.agent.get(`/api/v1/projects/${id}`).expect(200)).body.data.following;
    expect(await following()).toBe(false);
    await follow().expect(204);
    await follow().expect(204); // idempotent
    expect(await following()).toBe(true); // PP1.6-S15: the page's Follow button
    expect(await prisma.follow.count({ where: { targetType: 'project', targetId: id } })).toBe(1);
    await publish(id, 'private');
    await member.agent
      .put(`/api/v1/follows/project/${randomUUID()}`)
      .set('X-CSRF-Token', member.csrf)
      .expect(404);
  });
});
