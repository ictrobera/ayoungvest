import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { expectAudited } from '../helpers/audit.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.10-S02a (OPP-01, OPP-02, OPP-04, TRS-06, SEC-01; D-422): curators create and edit listings
// with every field, duplicate warnings that need a reason, verification reset on key edits,
// audited unconfirmed toggles, mark checked and the curation list.
const clock = new FakeClock(new Date('2026-12-01T09:00:00Z'));
const { app, container } = buildTestApp({ clock });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let curator: Client;
let admin: Client;
let member: Client;

const fields = {
  title: 'Green Seed Grant',
  organizationName: 'Example Foundation',
  type: 'grant',
  sourceUrl: 'https://example.org/calls/green-seed',
  eligibleGeography: ['east_africa'],
  sectors: ['agritech'],
  stages: ['idea'],
  deadline: '2027-01-31',
  deadlineTimezone: 'Africa/Nairobi',
};

const create = (client: Client, body: Record<string, unknown> = { fields }) =>
  client.agent.post('/api/v1/curation/opportunities').set('X-CSRF-Token', client.csrf).send(body);
const edit = (client: Client, id: string, body: Record<string, unknown>) =>
  client.agent
    .patch(`/api/v1/curation/opportunities/${id}`)
    .set('X-CSRF-Token', client.csrf)
    .send(body);

beforeEach(async () => {
  await truncateAll(prisma);
  curator = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { roles: ['member', 'curator'] }),
  );
  admin = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { roles: ['member', 'admin'] }),
  );
  member = await signInAs(app, container, await createVerifiedUser(container));
});
afterAll(() => container.lifecycle.shutdown());

describe('[SEC-01] authorization', () => {
  it('visitors 401, members 403, curators and admins pass', async () => {
    expect((await asVisitor(app).get('/api/v1/curation/opportunities')).status).toBe(401);
    expect((await member.agent.get('/api/v1/curation/opportunities')).status).toBe(403);
    expect((await create(member)).status).toBe(403);
    expect((await curator.agent.get('/api/v1/curation/opportunities')).status).toBe(200);
    expect((await admin.agent.get('/api/v1/curation/opportunities')).status).toBe(200);
  });
});

describe('[OPP-01] create', () => {
  it('creates an audited draft with the deadline as a UTC instant, checked now', async () => {
    const res = await create(curator);
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      status: 'draft',
      verificationStatus: 'unverified',
      deadline: '2027-01-31',
      deadlineAt: '2027-01-31T20:59:59.000Z',
      lastCheckedAt: clock.now().toISOString(),
      description: null,
      unconfirmedFields: [],
    });
    await expectAudited(container, 'opportunity.listing.create', res.body.data.id, {
      actorId: curator.user.id,
    });
  });

  it.each([
    'title',
    'organizationName',
    'type',
    'sourceUrl',
    'eligibleGeography',
    'sectors',
    'stages',
  ])('a missing %s is 422', async (field) => {
    const res = await create(curator, { fields: { ...fields, [field]: undefined } });
    expect(res.status).toBe(422);
  });

  it('both a deadline and rolling is 422; an unknown source is 422', async () => {
    expect((await create(curator, { fields: { ...fields, rolling: true } })).status).toBe(422);
    const unknown = await create(curator, { fields: { ...fields, sourceId: newId() } });
    expect(unknown.status).toBe(422);
    expect(unknown.body.error.details.fieldErrors).toEqual({
      'fields.sourceId': ['SOURCE_NOT_FOUND'],
    });
  });
});

describe('duplicates (D-422)', () => {
  it('warns with the matches; a reason saves anyway and is audited', async () => {
    const first = (await create(curator)).body.data.id as string;
    const again = await create(curator, {
      fields: { ...fields, sourceUrl: 'https://www.example.org/calls/green-seed/?utm_source=x' },
    });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('DUPLICATE_SOURCE_URL');
    expect(again.body.error.details.matches).toEqual([
      { id: first, title: 'Green Seed Grant', status: 'draft' },
    ]);

    const saved = await create(curator, {
      fields,
      duplicateOverrideReason: 'Second round, new call',
    });
    expect(saved.status).toBe(201);
    await expectAudited(container, 'opportunity.listing.create', saved.body.data.id, {
      reason: 'Second round, new call',
      metadata: { duplicateOf: [first] },
    });
  });

  it('closed and archived listings do not count', async () => {
    const first = (await create(curator)).body.data.id as string;
    await prisma.opportunity.update({ where: { id: first }, data: { status: 'closed' } });
    expect((await create(curator)).status).toBe(201);
  });

  it('an edit that keeps the same URL is not a duplicate of itself', async () => {
    const id = (await create(curator)).body.data.id as string;
    expect(
      (await edit(curator, id, { fields: { ...fields, title: 'Green Seed Grant 2027' } })).status,
    ).toBe(200);
  });
});

describe('edit', () => {
  it('records the changed field names; a minor edit keeps verification', async () => {
    const id = (await create(curator)).body.data.id as string;
    await prisma.opportunity.update({
      where: { id },
      data: { verificationStatus: 'verified', verifiedAt: new Date() },
    });
    const res = await edit(curator, id, { fields: { ...fields, title: 'Green Seed Grant 2027' } });
    expect(res.body.data.verificationStatus).toBe('verified');
    await expectAudited(container, 'opportunity.listing.update', id, {
      metadata: { fields: ['title'] },
    });
  });

  it('a key-field edit on a verified listing resets it, audited', async () => {
    const id = (await create(curator)).body.data.id as string;
    await prisma.opportunity.update({
      where: { id },
      data: { verificationStatus: 'verified', verifiedAt: new Date() },
    });
    const res = await edit(curator, id, { fields: { ...fields, deadline: '2027-02-28' } });
    expect(res.body.data).toMatchObject({ verificationStatus: 'unverified', verifiedAt: null });
    await expectAudited(container, 'opportunity.verification.reset', id);
  });

  it('[OPP-04] unconfirmed and confirmed fields are audited one by one', async () => {
    const id = (await create(curator)).body.data.id as string;
    await edit(curator, id, {
      fields: { ...fields, benefits: 'USD 10,000', unconfirmedFields: ['benefits', 'deadline'] },
    });
    const marked = await prisma.auditEvent.findMany({
      where: { action: 'opportunity.field.unconfirmed', targetId: id },
    });
    expect(marked.map((row) => (row.metadata as { field: string }).field).sort()).toEqual([
      'benefits',
      'deadline',
    ]);
    await edit(curator, id, {
      fields: { ...fields, benefits: 'USD 10,000', unconfirmedFields: ['deadline'] },
    });
    await expectAudited(container, 'opportunity.field.confirmed', id, {
      metadata: { field: 'benefits' },
    });
  });

  it('a closed listing can be corrected and stays closed; unknown ids are 404', async () => {
    const id = (await create(curator)).body.data.id as string;
    await prisma.opportunity.update({ where: { id }, data: { status: 'closed' } });
    const res = await edit(curator, id, { fields: { ...fields, title: 'Corrected' } });
    expect(res.body.data).toMatchObject({ status: 'closed', title: 'Corrected' });
    expect((await edit(curator, newId(), { fields })).status).toBe(404);
    expect((await curator.agent.get('/api/v1/curation/opportunities/not-a-uuid')).status).toBe(404);
  });
});

describe('[OPP-02] mark checked and the list', () => {
  it('mark-checked updates the date and is audited', async () => {
    const id = (await create(curator)).body.data.id as string;
    clock.advance(5 * 86_400_000);
    const res = await curator.agent
      .post(`/api/v1/curation/opportunities/${id}/mark-checked`)
      .set('X-CSRF-Token', curator.csrf);
    expect(res.status).toBe(204);
    const row = await prisma.opportunity.findUniqueOrThrow({ where: { id } });
    expect(row.lastCheckedAt).toEqual(clock.now());
    await expectAudited(container, 'opportunity.listing.mark_checked', id, {
      actorId: curator.user.id,
    });
  });

  it('filters by status, query and stale (open, not checked for 30 days)', async () => {
    const stale = (await create(curator)).body.data.id as string;
    const fresh = (
      await create(curator, {
        fields: { ...fields, title: 'Water Fund', sourceUrl: 'https://example.org/water' },
      })
    ).body.data.id as string;
    await prisma.opportunity.updateMany({
      where: { id: { in: [stale, fresh] } },
      data: { status: 'open' },
    });
    await prisma.opportunity.update({
      where: { id: stale },
      data: { lastCheckedAt: new Date(clock.now().getTime() - 31 * 86_400_000) },
    });
    const ids = async (query: string) =>
      (
        (await curator.agent.get(`/api/v1/curation/opportunities?${query}`)).body.data as {
          id: string;
        }[]
      ).map((r) => r.id);
    expect(await ids('stale=true')).toEqual([stale]);
    expect(await ids('q=water')).toEqual([fresh]);
    // Any case, on PostgreSQL (mode: 'insensitive') and MySQL (the _ci collation) alike (D-652).
    expect(await ids('q=WATER%20fUND')).toEqual([fresh]);
    expect(await ids('status=draft')).toEqual([]);
    expect((await ids('status=open')).sort()).toEqual([stale, fresh].sort());
  });
});
