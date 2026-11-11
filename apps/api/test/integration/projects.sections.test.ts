import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.6-S04 (PRJ-04, UI-05, D-g, D-299 A-6): section saves with version checks, the history rule,
// and the project followers list.
const clock = new FakeClock(new Date());
const { app, container } = buildTestApp({ clock, queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let owner: Client;
let member: Client;
let id: string;

const basics = {
  title: 'Soil sensors',
  summary: 'Low-cost soil moisture sensors.',
  type: 'startup',
  stage: 'prototype',
  primarySector: 'agritech',
};
const save = (
  section: string,
  fields: object,
  expectedVersion: number,
  extra: object = {},
  client = owner,
) =>
  client.agent
    .patch(`/api/v1/projects/${id}/sections/${section}`)
    .set('X-CSRF-Token', client.csrf)
    .send({ expectedVersion, fields, ...extra });
const revisions = (section: string) =>
  prisma.projectRevision.count({ where: { projectId: id, section } });
const minutes = (n: number) => clock.set(new Date(clock.now().getTime() + n * 60_000));

beforeEach(async () => {
  await truncateAll(prisma);
  clock.set(new Date());
  owner = await signInAs(app, container, await createVerifiedUser(container));
  member = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { displayName: 'Dawit' }),
  );
  id = (
    await owner.agent
      .post('/api/v1/projects')
      .set('X-CSRF-Token', owner.csrf)
      .send(basics)
      .expect(201)
  ).body.data.id;
});
afterAll(() => container.lifecycle.shutdown());

describe('saving sections', () => {
  it('saves, bumps the section version and records the change', async () => {
    const res = await save('details', { problem: 'Farmers overwater.' }, 0).expect(200);
    expect(res.body.data).toMatchObject({
      problem: 'Farmers overwater.',
      sectionVersions: { details: 1 },
    });
    expect(await revisions('details')).toBe(1);
    expect(await prisma.outboxEvent.count({ where: { type: 'ProjectUpdated' } })).toBe(1);
  });

  it('[D-g] a stale version gets 409 with the current values; nothing is overwritten', async () => {
    await save('details', { problem: 'Mine' }, 0).expect(200);
    const res = await save('details', { problem: 'Theirs' }, 0).expect(409);
    expect(res.body.error.code).toBe('EDIT_CONFLICT');
    expect(res.body.error.details).toMatchObject({
      currentVersion: 1,
      current: { problem: 'Mine' },
    });
    expect((await prisma.project.findUniqueOrThrow({ where: { id } })).problem).toBe('Mine');
  });

  it('a save that changes nothing keeps the version and adds no history', async () => {
    await save('location', { city: 'Hawassa' }, 0).expect(200);
    const again = await save('location', { city: 'Hawassa' }, 1).expect(200);
    expect(again.body.data.sectionVersions.location).toBe(1);
    expect(await revisions('location')).toBe(1);
  });

  it('[A-6] autosaves add history at most every 10 minutes; checkpoints always do', async () => {
    await save('details', { problem: 'a' }, 0).expect(200);
    minutes(5);
    await save('details', { problem: 'ab' }, 1).expect(200);
    expect(await revisions('details')).toBe(1);
    await save('details', { problem: 'abc' }, 2, { checkpoint: true }).expect(200);
    expect(await revisions('details')).toBe(2);
    minutes(11);
    [owner] = [await signInAs(app, container, owner.user)];
    await save('details', { problem: 'abcd' }, 3).expect(200);
    expect(await revisions('details')).toBe(3);
  });

  it('basics, tags, skills and links, with their rules', async () => {
    await save('basics', { ...basics, extraSectors: ['agritech'] }, 0).expect(422);
    await save(
      'basics',
      { ...basics, title: 'Soil sensors v2', extraSectors: ['climate'] },
      0,
    ).expect(200);
    await save(
      'tags',
      { supportNeeded: ['mentor', 'pilot_customer'], impactTags: ['sdg_02_zero_hunger'] },
      0,
    ).expect(200);
    await save('skills', { skills: ['IoT', 'iot', 'Embedded systems'] }, 0).expect(200);
    const res = await save(
      'links',
      { links: [{ label: 'Site', url: 'https://example.com' }] },
      0,
    ).expect(200);
    expect(res.body.data).toMatchObject({
      title: 'Soil sensors v2',
      extraSectors: ['climate'],
      supportNeeded: ['mentor', 'pilot_customer'],
      impactTags: ['sdg_02_zero_hunger'],
      skills: ['IoT', 'Embedded systems'],
      links: [{ label: 'Site', url: 'https://example.com' }],
    });
    await save('budget', { price: 1 }, 0).expect(422);
  });

  it('only the team edits; archived projects are read-only', async () => {
    await save('details', { problem: 'x' }, 0, {}, member).expect(404);
    await prisma.project.update({ where: { id }, data: { status: 'archived' } });
    expect((await save('details', { problem: 'x' }, 0).expect(409)).body.error.code).toBe(
      'PROJECT_ARCHIVED',
    );
    await prisma.project.update({
      where: { id },
      data: { status: 'draft', deletedAt: new Date() },
    });
    await save('details', { problem: 'x' }, 0).expect(404);
  });
});

describe('project followers', () => {
  it('the owner sees them; others get not found', async () => {
    await prisma.project.update({
      where: { id },
      data: { status: 'published', visibility: 'members' },
    });
    await member.agent
      .put(`/api/v1/follows/project/${id}`)
      .set('X-CSRF-Token', member.csrf)
      .expect(204);
    const res = await owner.agent.get(`/api/v1/projects/${id}/followers`).expect(200);
    expect(res.body).toMatchObject({
      total: 1,
      data: [{ displayName: 'Dawit' }],
      nextCursor: null,
    });
    await member.agent.get(`/api/v1/projects/${id}/followers`).expect(404);
  });
});
