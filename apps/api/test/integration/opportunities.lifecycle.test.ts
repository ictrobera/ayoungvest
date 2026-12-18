import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { newId } from '../../src/shared/domain/ids.js';
import { jsonPath } from '../../src/shared/infrastructure/prisma.js';
import { buildTestApp } from '../helpers/app.js';
import { expectAudited } from '../helpers/audit.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.10-S02b (OPP-01, OPP-03, OPP-07 hooks, TRS-06, C-6, LEG-05; D-422): publish only listings
// that pass the publish rules from a permitted, matching source with a deadline ahead; close,
// archive, hide and unhide with a reason; every change audited and published as an event.
const clock = new FakeClock(new Date('2026-12-01T09:00:00Z'));
const { app, container } = buildTestApp({ clock });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let curator: Client;
let member: Client;

const fields = {
  title: 'Green Seed Grant',
  organizationName: 'Example Foundation',
  type: 'grant',
  sourceUrl: 'https://apply.example.org/green-seed',
  eligibleGeography: ['east_africa'],
  sectors: ['agritech'],
  stages: ['idea'],
  deadline: '2027-01-31',
  deadlineTimezone: 'Africa/Nairobi',
};

async function source(
  permittedUse:
    'link_and_summary' | 'full_text_permitted' | 'unknown' | 'not_permitted' = 'link_and_summary',
) {
  const id = newId();
  await prisma.opportunitySource.create({
    data: {
      id,
      name: 'Example Foundation',
      permittedUse,
      createdBy: curator.user.id,
      createdAt: clock.now(),
      domains: { create: [{ domain: `example${id.slice(0, 8)}.org` }] },
    },
  });
  return { id, domain: `example${id.slice(0, 8)}.org` };
}

async function draft(overrides: Record<string, unknown> = {}) {
  const res = await curator.agent
    .post('/api/v1/curation/opportunities')
    .set('X-CSRF-Token', curator.csrf)
    .send({ fields: { ...fields, ...overrides } });
  expect(res.status).toBe(201);
  return res.body.data.id as string;
}

async function permittedDraft(
  overrides: Record<string, unknown> = {},
  use?: Parameters<typeof source>[0],
) {
  const s = await source(use);
  return draft({ sourceId: s.id, sourceUrl: `https://apply.${s.domain}/green-seed`, ...overrides });
}

const act = (client: Client, id: string, change: string, body?: object) =>
  client.agent
    .post(`/api/v1/curation/opportunities/${id}/${change}`)
    .set('X-CSRF-Token', client.csrf)
    .send(body ?? {});

const events = (type: string, id: string) =>
  prisma.outboxEvent.count({
    where: { type, payload: { path: jsonPath('opportunityId'), equals: id } },
  });

beforeEach(async () => {
  await truncateAll(prisma);
  curator = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { roles: ['member', 'curator'] }),
  );
  member = await signInAs(app, container, await createVerifiedUser(container));
});
afterAll(() => container.lifecycle.shutdown());

describe('publish', () => {
  it('opens a listing from a permitted source whose domain matches; audited, with an event', async () => {
    const id = await permittedDraft();
    const res = await act(curator, id, 'publish');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('open');
    await expectAudited(container, 'opportunity.listing.publish', id, {
      metadata: { from: 'draft' },
    });
    expect(await events('OpportunityPublished', id)).toBe(1);
  });

  it('publishes a rolling listing', async () => {
    const id = await permittedDraft({ deadline: null, deadlineTimezone: null, rolling: true });
    expect((await act(curator, id, 'publish')).body.data.status).toBe('open');
  });

  it.each([
    ['no source', async () => draft(), ['SOURCE_REQUIRED']],
    [
      'a source of unknown use',
      async () => permittedDraft({}, 'unknown'),
      ['SOURCE_NOT_PERMITTED'],
    ],
    [
      'a source that forbids use',
      async () => permittedDraft({}, 'not_permitted'),
      ['SOURCE_NOT_PERMITTED'],
    ],
    [
      'a URL outside the source',
      async () => permittedDraft({ sourceUrl: 'https://elsewhere.org/x' }),
      ['SOURCE_DOMAIN_MISMATCH'],
    ],
    [
      'a description longer than a summary',
      async () => permittedDraft({ description: 'x'.repeat(1_501) }),
      ['DESCRIPTION_TOO_LONG'],
    ],
    [
      'a deadline already past',
      async () => permittedDraft({ deadline: '2026-11-30' }),
      ['DEADLINE_PASSED'],
    ],
  ])('is 422 with the reasons for %s', async (_name, make, problems) => {
    const id = await make();
    const res = await act(curator, id, 'publish');
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('OPPORTUNITY_NOT_PUBLISHABLE');
    expect(res.body.error.details.problems).toEqual(problems);
    expect((await prisma.opportunity.findUniqueOrThrow({ where: { id } })).status).toBe('draft');
  });

  it('a long description is fine when the source permits full text', async () => {
    const id = await permittedDraft({ description: 'x'.repeat(1_501) }, 'full_text_permitted');
    expect((await act(curator, id, 'publish')).status).toBe(200);
  });

  it('only drafts publish; members are 403', async () => {
    const id = await permittedDraft();
    expect((await act(member, id, 'publish')).status).toBe(403);
    await act(curator, id, 'publish');
    const again = await act(curator, id, 'publish');
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('OPPORTUNITY_STATE_CONFLICT');
  });
});

describe('close and archive', () => {
  it('closes an open listing with closedAt; a draft cannot be closed', async () => {
    const id = await permittedDraft();
    expect((await act(curator, id, 'close')).status).toBe(409);
    await act(curator, id, 'publish');
    const res = await act(curator, id, 'close');
    expect(res.body.data).toMatchObject({ status: 'closed', closedAt: clock.now().toISOString() });
    await expectAudited(container, 'opportunity.listing.close', id, { metadata: { from: 'open' } });
    expect(await events('OpportunityClosed', id)).toBe(1);
  });

  it('archives a draft, an open or a closed listing, once', async () => {
    const id = await draft();
    expect((await act(curator, id, 'archive')).body.data.status).toBe('archived');
    expect((await act(curator, id, 'archive')).status).toBe(409);
    await expectAudited(container, 'opportunity.listing.archive', id);
    expect(await events('OpportunityArchived', id)).toBe(1);
  });
});

describe('hide and unhide (OPP-07 hooks)', () => {
  it('needs a reason; both are audited with it and published as events', async () => {
    const id = await permittedDraft();
    expect((await act(curator, id, 'hide')).status).toBe(422);
    const hidden = await act(curator, id, 'hide', { reason: 'Reported as a scam' });
    expect(hidden.body.data.hidden).toBe(true);
    await expectAudited(container, 'opportunity.listing.hide', id, {
      reason: 'Reported as a scam',
    });
    expect((await act(curator, id, 'hide', { reason: 'Again please' })).status).toBe(409);

    const shown = await act(curator, id, 'unhide', { reason: 'Checked with the organizer' });
    expect(shown.body.data.hidden).toBe(false);
    await expectAudited(container, 'opportunity.listing.unhide', id, {
      reason: 'Checked with the organizer',
    });
    const row = await prisma.opportunity.findUniqueOrThrow({ where: { id } });
    expect([row.hiddenReason, row.hiddenBy, row.hiddenAt]).toEqual([null, null, null]);
    expect(await events('OpportunityHiddenChanged', id)).toBe(2);
  });

  it('unknown listings are 404', async () => {
    expect((await act(curator, newId(), 'hide', { reason: 'Because' })).status).toBe(404);
    expect((await act(curator, 'nope', 'publish')).status).toBe(404);
  });
});
