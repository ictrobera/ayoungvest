import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { startJobs } from '../../src/jobs/runner.js';
import { metaCacheKey } from '../../src/modules/profiles/application/meta.service.js';
import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs, type TestUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { clearCacheEntries } from '../helpers/rate-limit.js';

// PP1.3-S07 (PRF-06): GET /profiles/:id/meta for link previews, its cache and invalidation.
const { app, container } = buildTestApp({ jobScope: `test-${randomUUID()}` });
const { prisma } = container;
let owner: TestUser;
const meta = (id: string) => asVisitor(app).get(`/api/v1/profiles/${id}/meta`).expect(200);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(check: () => Promise<boolean>, timeoutMs = 8_000) {
  const start = Date.now();
  while (!(await check())) {
    if (Date.now() - start > timeoutMs) throw new Error('waitFor timed out');
    await sleep(50);
  }
}
const cachedRow = () => prisma.cacheEntry.findUnique({ where: { key: metaCacheKey(owner.id) } });
const cached = () => cachedRow().then((row) => row !== null);

beforeAll(() => void startJobs(container));
beforeEach(async () => {
  await truncateAll(prisma);
  await clearCacheEntries(prisma, 'profile-meta:');
  owner = await createVerifiedUser(container, { displayName: 'Tigist <b>Bekele</b>' });
  await prisma.profile.update({
    where: { userId: owner.id },
    data: { headline: 'Agritech founder', avatarKey: 'avatars/a.webp' },
  });
});
afterAll(async () => {
  await container.lifecycle.shutdown();
});

describe('GET /profiles/:id/meta', () => {
  it('a public profile: name, headline and photo URL only', async () => {
    await prisma.profile.update({ where: { userId: owner.id }, data: { visibility: 'public' } });
    const res = await meta(owner.id);
    expect(res.body.data).toEqual({
      indexable: true,
      name: 'Tigist <b>Bekele</b>', // escaped by the web middleware, not here
      headline: 'Agritech founder',
      avatarUrl: container.storage.publicUrl('avatars/a.webp'),
    });
    expect(res.headers['x-robots-tag']).toBe('noindex');
  });

  it('members-only, banned, unknown and malformed ids give byte-identical answers', async () => {
    const banned = await createVerifiedUser(container, { status: 'banned' });
    await prisma.profile.update({ where: { userId: banned.id }, data: { visibility: 'public' } });
    const unknown = randomUUID();
    const bodies = await Promise.all(
      [owner.id, banned.id, unknown, 'not-a-uuid'].map(async (id) => (await meta(id)).text),
    );
    expect(new Set(bodies).size).toBe(1);
    expect(JSON.parse(bodies[0]!)).toEqual({ data: { indexable: false } });
    // R1b-F2 (D-627): the generic answer isn't cached, so random ids add no rows.
    const keys = [owner.id, banned.id, unknown].map(metaCacheKey);
    expect(await prisma.cacheEntry.count({ where: { key: { in: keys } } })).toBe(0);
  });

  it('is cached for 5 minutes and cleared when the profile changes', async () => {
    await prisma.profile.update({ where: { userId: owner.id }, data: { visibility: 'public' } });
    expect((await meta(owner.id)).body.data.indexable).toBe(true);
    const expiresAt = (await cachedRow())?.expiresAt.getTime() ?? 0;
    expect(expiresAt - Date.now()).toBeGreaterThan(290_000);
    // A direct database change isn't seen while cached…
    await prisma.profile.update({ where: { userId: owner.id }, data: { headline: 'Changed' } });
    expect((await meta(owner.id)).body.data.headline).toBe('Agritech founder');
    // …but a change through the API clears it (outbox: ProfileVisibilityChanged).
    const client = await signInAs(app, container, owner);
    await client.agent
      .patch('/api/v1/me/profile')
      .set('X-CSRF-Token', client.csrf)
      .send({ visibility: 'members' })
      .expect(200);
    await waitFor(async () => !(await cached()));
    expect((await meta(owner.id)).body.data).toEqual({ indexable: false });
  });

  it('an avatar change clears it too (ProfileUpdated)', async () => {
    await prisma.profile.update({ where: { userId: owner.id }, data: { visibility: 'public' } });
    await meta(owner.id);
    expect(await cached()).toBe(true);
    const client = await signInAs(app, container, owner);
    await client.agent.delete('/api/v1/me/avatar').set('X-CSRF-Token', client.csrf).expect(204);
    await waitFor(async () => !(await cached()));
    expect((await meta(owner.id)).body.data.avatarUrl).toBeNull();
  });
});
