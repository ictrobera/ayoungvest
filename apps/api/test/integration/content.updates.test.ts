import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.8-S05 (PRJ-08; D-339 A-3, A-7; D-349): project updates against PostgreSQL: who posts,
// who reads the log, who edits and deletes, and the author's current role.
const { app, container } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let owner: Client;
let editor: Client;
let member: Client;
let projectId: string;

const postUpdate = (client: Client, body = 'Week 1: sensors installed.') =>
  client.agent
    .post(`/api/v1/projects/${projectId}/updates`)
    .set('X-CSRF-Token', client.csrf)
    .send({ body });
const log = (client: Client) => client.agent.get(`/api/v1/projects/${projectId}/updates`);
const editUpdate = (client: Client, id: string, body: object) =>
  client.agent
    .patch(`/api/v1/projects/${projectId}/updates/${id}`)
    .set('X-CSRF-Token', client.csrf)
    .send(body);
const setProject = (data: object) => prisma.project.update({ where: { id: projectId }, data });

beforeEach(async () => {
  await truncateAll(prisma);
  for (const key of await container.redis.keys('rl*')) await container.redis.del(key);
  owner = await signInAs(app, container, await createVerifiedUser(container));
  editor = await signInAs(app, container, await createVerifiedUser(container));
  member = await signInAs(app, container, await createVerifiedUser(container));
  projectId = (
    await owner.agent
      .post('/api/v1/projects')
      .set('X-CSRF-Token', owner.csrf)
      .send({
        title: 'Soil sensors',
        summary: 'Sensors.',
        type: 'startup',
        stage: 'idea',
        primarySector: 'agritech',
      })
      .expect(201)
  ).body.data.id;
  await setProject({ status: 'published', visibility: 'members', publishedAt: new Date() });
  await prisma.projectMember.create({
    data: { projectId, userId: editor.user.id, permission: 'editor', joinedAt: new Date() },
  });
});
afterAll(() => container.lifecycle.shutdown());

describe('[PRJ-08] posting', () => {
  it('owners and editors post; the log shows them newest first with the author’s role', async () => {
    const before = new Date('2020-01-01T00:00:00.000Z');
    await setProject({ lastActivityAt: before });
    await postUpdate(owner, 'First').expect(201);
    const res = await postUpdate(editor, 'Second').expect(201);
    expect(res.body.data).toMatchObject({
      body: 'Second',
      authorRole: 'editor',
      project: { id: projectId, title: 'Soil sensors' },
    });
    const after = (await prisma.project.findUniqueOrThrow({ where: { id: projectId } }))
      .lastActivityAt;
    expect(after.getTime()).toBeGreaterThan(before.getTime());
    const list = await log(member).expect(200);
    expect(list.body.data.map((u: { body: string }) => u.body)).toEqual(['Second', 'First']);
    expect(await prisma.outboxEvent.count({ where: { type: 'ProjectUpdatePosted' } })).toBe(2);
  });

  it('members of the site but not the team cannot post; drafts and archived projects take none', async () => {
    expect((await postUpdate(member).expect(403)).body.error.code).toBe('FORBIDDEN');
    await setProject({ status: 'archived' });
    expect((await postUpdate(owner).expect(409)).body.error.code).toBe('PROJECT_ARCHIVED');
    await setProject({ status: 'draft' });
    expect((await postUpdate(owner).expect(409)).body.error.code).toBe('PROJECT_NOT_PUBLISHED');
  });
});

describe('[A-7] reading', () => {
  it('only with the full project: visitors are refused; invited-only projects stay private', async () => {
    await postUpdate(owner).expect(201);
    await asVisitor(app).get(`/api/v1/projects/${projectId}/updates`).expect(401);
    await setProject({ visibility: 'invited' });
    expect((await log(member).expect(403)).body.error.code).toBe('PROJECT_PRIVATE');
    expect((await log(editor).expect(200)).body.data).toHaveLength(1);
  });

  it('a reader never sees updates from someone they block or who blocks them', async () => {
    await postUpdate(editor).expect(201);
    await prisma.block.create({
      data: { blockerId: editor.user.id, blockedId: member.user.id, createdAt: new Date() },
    });
    await container.cache.del(`blocks:${member.user.id}`);
    expect((await log(member).expect(200)).body.data).toEqual([]);
  });
});

describe('[PRJ-08] editing and deleting', () => {
  it('owners edit any update, editors their own while editors; every version is kept', async () => {
    const editorsUpdate = (await postUpdate(editor).expect(201)).body.data.id;
    const ownersUpdate = (await postUpdate(owner).expect(201)).body.data.id;
    const edited = await editUpdate(owner, editorsUpdate, { body: 'Fixed by the owner' }).expect(
      200,
    );
    expect(edited.body.data.editedAt).not.toBeNull();
    await editUpdate(editor, ownersUpdate, { body: 'Nope' }).expect(404);
    await editUpdate(editor, editorsUpdate, { body: 'Mine again' }).expect(200);
    expect(await prisma.contentRevision.count({ where: { targetId: editorsUpdate } })).toBe(3);
    await prisma.projectMember.update({
      where: { projectId_userId: { projectId, userId: editor.user.id } },
      data: { permission: 'member' },
    });
    await editUpdate(editor, editorsUpdate, { body: 'Too late' }).expect(404);
  });

  it('authors delete their own, also after leaving; then their role shows as gone', async () => {
    const id = (await postUpdate(editor).expect(201)).body.data.id;
    const other = (await postUpdate(editor, 'Another').expect(201)).body.data.id;
    await owner.agent
      .delete(`/api/v1/projects/${projectId}/updates/${id}`)
      .set('X-CSRF-Token', owner.csrf)
      .expect(404); // removing someone else's update comes with S06
    await prisma.projectMember.delete({
      where: { projectId_userId: { projectId, userId: editor.user.id } },
    });
    const list = (await log(owner).expect(200)).body.data;
    expect(list.find((u: { id: string }) => u.id === other).authorRole).toBeNull();
    await editor.agent
      .delete(`/api/v1/projects/${projectId}/updates/${id}`)
      .set('X-CSRF-Token', editor.csrf)
      .expect(204);
    expect((await log(owner).expect(200)).body.data.map((u: { id: string }) => u.id)).toEqual([
      other,
    ]);
  });
});
