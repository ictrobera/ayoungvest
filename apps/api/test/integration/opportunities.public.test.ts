import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { registerOutboxHandlers } from '../../src/jobs/index.js';
import { newId } from '../../src/shared/domain/ids.js';
import { OutboxDispatcher, OutboxHandlerRegistry } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.10-S04a (OPP-02–05; D-422 A-4): visitors and members search the Hub and open listings; the
// index follows every change; past its deadline a listing drops out of the default results at once
// (OPP-03a); verified rank first, "Under review" lower, hidden never; fields read as stated,
// unconfirmed or not stated; deadlines are labelled in the viewer's zone.
const clock = new FakeClock(new Date('2026-12-01T09:00:00Z'));
const { app, container } = buildTestApp({ clock, queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let curator: Client;
let sourceId: string;
const quiet = { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} };
const registry = new OutboxHandlerRegistry();
const dispatcher = new OutboxDispatcher({
  prisma,
  registry,
  clock,
  logger: quiet,
  errorReporter: { captureException: () => {}, flush: async () => {} },
  instanceId: 't',
  workerMode: 'separate',
  random: () => 0.5,
});
const deliver = async () => {
  while ((await dispatcher.pollOnce()) > 0);
};

const send = (path: string, body: object = {}, method: 'post' | 'patch' = 'post') =>
  curator.agent[method](`/api/v1${path}`).set('X-CSRF-Token', curator.csrf).send(body);

const base = {
  organizationName: 'Example Foundation',
  type: 'grant',
  eligibleGeography: ['east_africa'],
  sectors: ['agritech'],
  stages: ['idea'],
  deadline: '2027-01-31',
  deadlineTimezone: 'Africa/Nairobi',
};
async function listing(title: string, extra: Record<string, unknown> = {}, publish = true) {
  const fields = {
    ...base,
    title,
    sourceId,
    sourceUrl: `https://example.org/${randomUUID()}`,
    ...extra,
  };
  const res = await send('/curation/opportunities', { fields });
  expect(res.status).toBe(201);
  const id = res.body.data.id as string;
  if (publish) expect((await send(`/curation/opportunities/${id}/publish`)).status).toBe(200);
  await deliver();
  return id;
}
const hub = async (query = '') =>
  (
    await asVisitor(app)
      .get(`/api/v1/opportunities${query ? `?${query}` : ''}`)
      .expect(200)
  ).body.data as {
    data: { id: string; title: string; status: string; deadline: { label: unknown } }[];
    total: number | string;
  };
const titles = async (query = '') => (await hub(query)).data.map((r) => r.title);

beforeAll(() => registerOutboxHandlers(registry, container));
beforeEach(async () => {
  await truncateAll(prisma);
  // The visitor search limit (20 a minute) lives in Redis, outside the truncated tables.
  for (const key of await container.redis.keys('rl*')) await container.redis.del(key);
  clock.set(new Date('2026-12-01T09:00:00Z'));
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

describe('[OPP-05] what the Hub shows', () => {
  it('visitors find published listings; drafts, hidden and archived ones never', async () => {
    await listing('Open grant');
    await listing('Draft grant', {}, false);
    const hidden = await listing('Hidden grant');
    await send(`/curation/opportunities/${hidden}/hide`, { reason: 'Reported scam' });
    const archived = await listing('Archived grant');
    await send(`/curation/opportunities/${archived}/archive`);
    await deliver();
    expect(await titles()).toEqual(['Open grant']);
    expect((await hub()).total).toBe(1);
  });

  it('[OPP-03] past its deadline a listing leaves the default results at once; closed ones on request', async () => {
    const id = await listing('Closing soon', {
      deadline: '2026-12-01T13:00',
      deadlineTimezone: 'Africa/Nairobi',
    });
    expect(await titles()).toEqual(['Closing soon']);
    clock.advance(61 * 60_000); // 10:01 UTC: a minute after 13:00 in Nairobi
    expect(await titles()).toEqual([]);
    expect(await titles('status=closed')).toEqual(['Closing soon']);
    const detail = await asVisitor(app).get(`/api/v1/opportunities/${id}`).expect(200);
    expect(detail.body.data).toMatchObject({
      status: 'closed',
      deadline: { label: { kind: 'closed' } },
    });
    expect(detail.body.data.sourceUrl).toMatch(/^https:\/\/example\.org\//);
  });

  it('filters by keyword, type, sector, stage, geography and verified only', async () => {
    await listing('Solar fellowship', {
      type: 'fellowship',
      sectors: ['cleantech_energy'],
      stages: ['mvp'],
      eligibleGeography: ['ET'],
    });
    const verified = await listing('Farm grant');
    await send(`/curation/opportunities/${verified}/verify`, {
      method: 'official_source_page',
      note: 'Checked the call page.',
    });
    await deliver();
    expect(await titles('q=solar')).toEqual(['Solar fellowship']);
    expect(await titles('types=fellowship')).toEqual(['Solar fellowship']);
    expect(await titles('sectors=agritech')).toEqual(['Farm grant']);
    expect(await titles('stages=mvp,growth')).toEqual(['Solar fellowship']);
    expect(await titles('geographies=ET')).toEqual(['Solar fellowship']);
    expect(await titles('verifiedOnly=true')).toEqual(['Farm grant']);
    expect((await asVisitor(app).get('/api/v1/opportunities?types=loan')).status).toBe(422);
  });

  it('deadline window: confirmed deadlines only, never rolling or unconfirmed ones', async () => {
    await listing('Soon', { deadline: '2026-12-05' });
    await listing('Soon but unconfirmed', {
      deadline: '2026-12-05',
      unconfirmedFields: ['deadline'],
    });
    await listing('Rolling', { deadline: null, deadlineTimezone: null, rolling: true });
    await listing('Later', { deadline: '2027-03-01' });
    expect(await titles('deadlineWithinDays=7')).toEqual(['Soon']);
  });

  it('orders verified first, "Under review" lower, then the soonest confirmed deadline', async () => {
    const late = await listing('Verified, late', { deadline: '2027-06-01' });
    await listing('Unverified, soon', { deadline: '2026-12-10' });
    await listing('Unverified, sooner but unconfirmed', {
      deadline: '2026-12-03',
      unconfirmedFields: ['deadline'],
    });
    await listing('Unverified, later', { deadline: '2027-02-01' });
    const reviewed = await listing('Verified, soon, under review', { deadline: '2026-12-08' });
    for (const id of [late, reviewed]) {
      await send(`/curation/opportunities/${id}/verify`, {
        method: 'official_source_page',
        note: 'Checked the call page.',
      });
    }
    await prisma.opportunity.update({
      where: { id: reviewed },
      data: { reviewState: 'under_review' },
    });
    await deliver();
    expect(await titles()).toEqual([
      'Verified, late',
      'Verified, soon, under review',
      'Unverified, soon',
      'Unverified, later',
      'Unverified, sooner but unconfirmed',
    ]);
  });

  it('an edit updates the index', async () => {
    const id = await listing('Old name');
    const res = await send(
      `/curation/opportunities/${id}`,
      {
        fields: {
          ...base,
          title: 'Renamed water fund',
          sourceId,
          sourceUrl: 'https://example.org/renamed',
        },
      },
      'patch',
    );
    expect(res.status).toBe(200);
    await deliver();
    expect(await titles('q=water')).toEqual(['Renamed water fund']);
  });
});

describe('[OPP-04] the listing page', () => {
  it('shows each field as stated, unconfirmed or not stated, with the verification date', async () => {
    const id = await listing('Green Seed Grant', {
      benefits: 'USD 10,000',
      eligibility: 'Startups in East Africa.',
      unconfirmedFields: ['benefits'],
    });
    const { data } = (await asVisitor(app).get(`/api/v1/opportunities/${id}`).expect(200)).body;
    expect(data).toMatchObject({
      status: 'open',
      benefits: { state: 'unconfirmed', value: 'USD 10,000' },
      eligibility: { state: 'stated', value: 'Startups in East Africa.' },
      requirements: { state: 'not_stated', value: null },
      applicationUrl: { state: 'not_stated', value: null },
      verification: { verified: false, verifiedAt: null },
      fullTextPermitted: false,
      underReview: false,
    });
  });

  it("labels the deadline in the viewer's zone; an unknown zone falls back to Addis Ababa", async () => {
    // The end of 2 December in Nairobi (UTC+3) is 20:59:59 UTC.
    const id = await listing('Two days', { deadline: '2026-12-02' });
    clock.set(new Date('2026-12-01T20:30:00Z')); // 23:30 in Nairobi and Addis Ababa, 20:30 in London
    const label = async (tz?: string) =>
      (
        await asVisitor(app)
          .get(`/api/v1/opportunities/${id}${tz ? `?tz=${tz}` : ''}`)
          .expect(200)
      ).body.data.deadline.label;
    // 24.5 hours left: one calendar day in Addis Ababa (the default zone).
    expect(await label()).toEqual({ kind: 'days_left', days: 1 });
    clock.set(new Date('2026-12-02T10:00:00Z')); // 11 hours left, still 2 December there
    expect(await label()).toEqual({ kind: 'closes_in_hours', hours: 11, today: true });
    clock.set(new Date('2026-11-30T09:00:00Z'));
    expect(await label('Europe/London')).toEqual({ kind: 'days_left', days: 2 });
    expect(await label('Mars/Olympus')).toEqual({ kind: 'days_left', days: 2 });
  });

  it('[A-4] drafts, hidden and archived listings are not found; a bad id too', async () => {
    const draft = await listing('Draft', {}, false);
    const hidden = await listing('Hidden');
    await send(`/curation/opportunities/${hidden}/hide`, { reason: 'Reported scam' });
    for (const id of [draft, hidden, newId(), 'not-a-uuid']) {
      expect((await asVisitor(app).get(`/api/v1/opportunities/${id}`)).status).toBe(404);
    }
  });
});
