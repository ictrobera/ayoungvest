import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.10-S05b (D-422 "Indexing and previews", A-7, D-430): previews for open listings only,
// indexable when verified and not under review; the sitemap lists exactly the indexable ones.
const clock = new FakeClock(new Date('2026-12-01T09:00:00Z'));
const { app, container } = buildTestApp({ clock });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let curator: Client;
let sourceId: string;

const send = (path: string, body: object = {}) =>
  curator.agent.post(`/api/v1${path}`).set('X-CSRF-Token', curator.csrf).send(body);
async function listing(title: string, extra: Record<string, unknown> = {}, verify = true) {
  const res = await send('/curation/opportunities', {
    fields: {
      title,
      organizationName: 'Example Foundation',
      type: 'grant',
      sourceId,
      sourceUrl: `https://example.org/${randomUUID()}`,
      eligibleGeography: ['global'],
      sectors: ['agritech'],
      stages: ['idea'],
      deadline: '2027-01-31',
      deadlineTimezone: 'Africa/Nairobi',
      ...extra,
    },
  });
  const id = res.body.data.id as string;
  await send(`/curation/opportunities/${id}/publish`);
  if (verify) {
    await send(`/curation/opportunities/${id}/verify`, {
      method: 'official_source_page',
      note: 'Checked the call page.',
    });
  }
  return id;
}
const meta = async (id: string) =>
  (await asVisitor(app).get(`/api/v1/opportunities/${id}/meta`).expect(200)).body.data;

beforeEach(async () => {
  await truncateAll(prisma);
  curator = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { roles: ['member', 'curator'] }),
  );
  sourceId = newId();
  await prisma.opportunitySource.create({
    data: {
      id: sourceId,
      name: 'Example Foundation',
      permittedUse: 'link_and_summary',
      createdBy: curator.user.id,
      createdAt: clock.now(),
      domains: { create: [{ domain: 'example.org' }] },
    },
  });
});
afterAll(() => container.lifecycle.shutdown());

describe('previews', () => {
  it('an open verified listing is indexable, with its deadline, label and a 200-character snippet', async () => {
    const id = await listing('Green Seed Grant', { description: 'x'.repeat(300) });
    const data = await meta(id);
    expect(data).toMatchObject({
      preview: 'indexable',
      title: 'Green Seed Grant',
      organizationName: 'Example Foundation',
      type: 'Grant',
      verification: 'Verified by curators on 1 Dec 2026',
      imageUrl: `${container.config.APP_ORIGIN}/og-default.png`,
    });
    expect(data.deadline).toMatch(/^Deadline: 31 Jan 2027 \(end of day, .+\)$/);
    expect(data.description).toHaveLength(200);
    expect(data.description.endsWith('…')).toBe(true);
  });

  it('an open unverified listing is preview only; an unconfirmed or rolling deadline says so', async () => {
    const a = await listing('Unverified', { unconfirmedFields: ['deadline'] }, false);
    expect(await meta(a)).toMatchObject({
      preview: 'preview_only',
      verification: 'Not yet verified — check the official source before applying.',
      deadline: 'Deadline unconfirmed',
    });
    const b = await listing('Rolling', { deadline: null, deadlineTimezone: null, rolling: true });
    expect((await meta(b)).deadline).toBe('Rolling deadline');
  });

  it('closed, past the deadline, under review, hidden, drafts and unknown ids get none', async () => {
    const closed = await listing('Closed');
    await send(`/curation/opportunities/${closed}/close`);
    const past = await listing('Past', { deadline: '2026-12-01T13:00' });
    const reviewed = await listing('Reviewed');
    await prisma.opportunity.update({
      where: { id: reviewed },
      data: { reviewState: 'under_review' },
    });
    const hidden = await listing('Hidden');
    await send(`/curation/opportunities/${hidden}/hide`, { reason: 'Reported as a scam' });
    clock.advance(2 * 3_600_000);
    for (const id of [closed, past, reviewed, hidden, newId(), 'nope']) {
      expect(await meta(id)).toEqual({ preview: 'none' });
    }
  });
});

describe('the sitemap (A-7)', () => {
  it('lists the indexable listings only, with the app origin, cacheable for an hour', async () => {
    const indexable = await listing('Indexable');
    await listing('Unverified', {}, false);
    const reviewed = await listing('Reviewed');
    await prisma.opportunity.update({
      where: { id: reviewed },
      data: { reviewState: 'under_review' },
    });
    const res = await asVisitor(app).get('/api/v1/sitemaps/opportunities.xml').expect(200);
    expect(res.headers['content-type']).toMatch(/application\/xml/);
    expect(res.headers['cache-control']).toBe('public, max-age=3600');
    const locs = [...res.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toEqual([`${container.config.APP_ORIGIN}/opportunities/${indexable}`]);
  });
});
