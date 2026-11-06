import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.3-S05 (PRF-02): experience, education and publication entries: create, edit, reorder and
// delete, owners only, within their caps (50, 50, 100).
const { app, container } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;

let me: Client;
const send = (
  client: Client,
  method: 'post' | 'patch' | 'put' | 'delete',
  path: string,
  body?: unknown,
) =>
  client.agent[method](`/api/v1/me/${path}`)
    .set('X-CSRF-Token', client.csrf)
    .send(body as object);
const fieldErrors = (res: {
  body: { error: { details: { fieldErrors: Record<string, string[]> } } };
}) => res.body.error.details.fieldErrors;
const profile = async () => (await me.agent.get('/api/v1/me/profile').expect(200)).body.data;

const EXAMPLES = {
  experiences: { title: 'Founder', organization: 'Agri Co', startDate: '2024-03', isCurrent: true },
  educations: { kind: 'training', institution: 'Hub', qualification: 'Bootcamp' },
  publications: { kind: 'research', title: 'Soil study', year: 2025, url: 'https://example.com/p' },
} as const;

beforeEach(async () => {
  await truncateAll(prisma);
  me = await signInAs(app, container, await createVerifiedUser(container));
});
afterAll(() => prisma.$disconnect());

describe.each(Object.entries(EXAMPLES))('%s (PRF-02)', (type, example) => {
  it('creates, edits, reorders and deletes', async () => {
    const a = (await send(me, 'post', type, example).expect(201)).body.data;
    const b = (await send(me, 'post', type, example).expect(201)).body.data;
    expect(a).toMatchObject(example);
    expect(a).not.toHaveProperty('profileId');
    const edited = await send(me, 'patch', `${type}/${a.id}`, { description: 'Edited.' }).expect(
      200,
    );
    expect(edited.body.data).toMatchObject({ ...example, description: 'Edited.' });
    await send(me, 'put', `${type}/order`, { ids: [b.id, a.id] }).expect(204);
    expect((await profile())[type].map((e: { id: string }) => e.id)).toEqual([b.id, a.id]);
    await send(me, 'delete', `${type}/${b.id}`).expect(204);
    expect((await profile())[type].map((e: { id: string }) => e.id)).toEqual([a.id]);
    await send(me, 'delete', `${type}/${a.id}`).expect(204);
    expect((await profile())[type]).toEqual([]);
  });

  it('another member can neither edit nor delete it (404); visitors 401; no CSRF 403', async () => {
    const entry = (await send(me, 'post', type, example).expect(201)).body.data;
    const other = await signInAs(app, container, await createVerifiedUser(container));
    const res = await send(other, 'patch', `${type}/${entry.id}`, { description: 'x' }).expect(404);
    expect(res.body.error.code).toBe('ENTRY_NOT_FOUND');
    await send(other, 'delete', `${type}/${entry.id}`).expect(404);
    await asVisitor(app).post(`/api/v1/me/${type}`).send(example).expect(401);
    const noCsrf = await me.agent.post(`/api/v1/me/${type}`).send(example).expect(403);
    expect(noCsrf.body.error.code).toBe('CSRF_INVALID');
  });

  it('reorder must list exactly the own entries, each once', async () => {
    const a = (await send(me, 'post', type, example).expect(201)).body.data;
    const b = (await send(me, 'post', type, example).expect(201)).body.data;
    const other = await signInAs(app, container, await createVerifiedUser(container));
    const foreign = (await send(other, 'post', type, example).expect(201)).body.data;
    for (const ids of [[a.id, foreign.id], [a.id], [a.id, a.id], [a.id, b.id, foreign.id]]) {
      const res = await send(me, 'put', `${type}/order`, { ids }).expect(422);
      expect(fieldErrors(res).ids).toEqual(['ORDER_MISMATCH']);
    }
  });
});

describe('caps (D-i)', () => {
  it.each([
    ['experiences', 50],
    ['educations', 50],
    ['publications', 100],
  ] as const)('one over the %s cap (%i) → 422 with the limit key', async (type, max) => {
    const rows = Array.from({ length: max }, (_, position) => ({
      id: randomUUID(),
      profileId: me.user.id,
      position,
      ...(type === 'experiences'
        ? { title: 't', organization: 'o', startDate: '2020-01' }
        : type === 'educations'
          ? { kind: 'education' as const, institution: 'i', qualification: 'q' }
          : { kind: 'research' as const, title: 't' }),
    }));
    if (type === 'experiences') await prisma.experience.createMany({ data: rows as never });
    if (type === 'educations') await prisma.education.createMany({ data: rows as never });
    if (type === 'publications') await prisma.publication.createMany({ data: rows as never });
    const res = await send(me, 'post', type, EXAMPLES[type]).expect(422);
    expect(fieldErrors(res)[type]).toEqual([`limit:${type}:${max}`]);
  });

  it('concurrent creates at the cap: exactly one succeeds', async () => {
    const rows = Array.from({ length: 49 }, (_, position) => ({
      id: randomUUID(),
      profileId: me.user.id,
      position,
      title: 't',
      organization: 'o',
      startDate: '2020-01',
    }));
    await prisma.experience.createMany({ data: rows });
    const results = await Promise.all(
      [1, 2, 3].map(() => send(me, 'post', 'experiences', EXAMPLES.experiences)),
    );
    expect(results.map((r) => r.status).sort()).toEqual([201, 422, 422]);
    expect(await prisma.experience.count()).toBe(50);
  });
});

describe('field rules', () => {
  it('experience dates: end before start, current with an end date, bad months', async () => {
    const base = { title: 'Dev', organization: 'Co', startDate: '2024-05' };
    const before = await send(me, 'post', 'experiences', { ...base, endDate: '2024-04' }).expect(
      422,
    );
    expect(fieldErrors(before).endDate).toEqual(['END_BEFORE_START']);
    const current = await send(me, 'post', 'experiences', {
      ...base,
      endDate: '2024-06',
      isCurrent: true,
    }).expect(422);
    expect(fieldErrors(current).endDate).toEqual(['CURRENT_WITH_END']);
    const month = await send(me, 'post', 'experiences', { ...base, startDate: '2024-13' }).expect(
      422,
    );
    expect(fieldErrors(month).startDate).toEqual(['DATE_INVALID']);
  });

  it('a PATCH is checked against the merged entry', async () => {
    const entry = (
      await send(me, 'post', 'experiences', {
        title: 'Dev',
        organization: 'Co',
        startDate: '2024-05',
        isCurrent: true,
      }).expect(201)
    ).body.data;
    const res = await send(me, 'patch', `experiences/${entry.id}`, { endDate: '2025-01' }).expect(
      422,
    );
    expect(fieldErrors(res).endDate).toEqual(['CURRENT_WITH_END']);
    await send(me, 'patch', `experiences/${entry.id}`, {
      endDate: '2025-01',
      isCurrent: false,
    }).expect(200);
    await send(me, 'patch', `experiences/${entry.id}`, { profileId: 'someone' }).expect(422);
  });

  it('publication links must be http(s); years up to next year', async () => {
    const bad = await send(me, 'post', 'publications', {
      kind: 'publication',
      title: 'Paper',
      url: 'javascript:alert(1)',
      year: new Date().getUTCFullYear() + 2,
    }).expect(422);
    expect(fieldErrors(bad)).toMatchObject({ url: ['URL_INVALID'], year: ['YEAR_INVALID'] });
  });
});
