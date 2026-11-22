import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { expectAudited } from '../helpers/audit.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.10-S03b (OPP-01, TRS-06, SEC-01; D-422): curators verify with a method and a note (the latest
// date drives the label), unverify with a reason; REQUIRE_SECOND_CURATOR keeps people from
// verifying their own listings; admins list verifications by curator and spot-check them.
const clock = new FakeClock(new Date('2026-12-01T09:00:00Z'));
const { app, container } = buildTestApp({ clock });
process.env.REQUIRE_SECOND_CURATOR = 'true';
const strict = buildTestApp({ clock });
delete process.env.REQUIRE_SECOND_CURATOR;
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let curator: Client;
let other: Client;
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
const check = { method: 'official_source_page', note: 'All fields checked on the call page.' };

const send = (client: Client, path: string, body: object = {}) =>
  client.agent.post(`/api/v1${path}`).set('X-CSRF-Token', client.csrf).send(body);
async function draft(by: Client = curator) {
  const res = await send(by, '/curation/opportunities', { fields });
  expect(res.status).toBe(201);
  return res.body.data.id as string;
}

beforeEach(async () => {
  await truncateAll(prisma);
  const user = (roles: ('member' | 'curator' | 'admin')[], displayName?: string) =>
    createVerifiedUser(container, { roles, ...(displayName ? { displayName } : {}) });
  curator = await signInAs(app, container, await user(['member', 'curator'], 'Hana'));
  other = await signInAs(app, container, await user(['member', 'curator'], 'Dawit'));
  admin = await signInAs(app, container, await user(['member', 'admin']));
  member = await signInAs(app, container, await user(['member']));
});
afterAll(async () => {
  await strict.container.lifecycle.shutdown();
  await container.lifecycle.shutdown();
});

describe('verify and unverify', () => {
  it('verifies with a method and note: kept, audited, also counts as checked', async () => {
    const id = await draft();
    clock.advance(86_400_000);
    const res = await send(curator, `/curation/opportunities/${id}/verify`, check);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      verificationStatus: 'verified',
      verifiedAt: clock.now().toISOString(),
      lastCheckedAt: clock.now().toISOString(),
    });
    expect(await prisma.opportunityVerification.count({ where: { opportunityId: id } })).toBe(1);
    await expectAudited(container, 'opportunity.verification.verify', id, {
      metadata: { method: 'official_source_page', again: false },
    });
    expect(
      await prisma.outboxEvent.count({ where: { type: 'OpportunityVerificationChanged' } }),
    ).toBe(1);
  });

  it('a later verification moves the date the label shows', async () => {
    const id = await draft();
    await send(curator, `/curation/opportunities/${id}/verify`, check);
    clock.advance(10 * 86_400_000);
    const again = await send(other, `/curation/opportunities/${id}/verify`, check);
    expect(again.body.data.verifiedAt).toBe(clock.now().toISOString());
    expect(await prisma.opportunityVerification.count({ where: { opportunityId: id } })).toBe(2);
  });

  it('needs a known method and a note of at least 5 characters; members are 403', async () => {
    const id = await draft();
    expect(
      (
        await send(curator, `/curation/opportunities/${id}/verify`, {
          method: 'guess',
          note: 'Looks right',
        })
      ).status,
    ).toBe(422);
    expect(
      (await send(curator, `/curation/opportunities/${id}/verify`, { ...check, note: 'ok' }))
        .status,
    ).toBe(422);
    expect((await send(member, `/curation/opportunities/${id}/verify`, check)).status).toBe(403);
    expect((await send(curator, `/curation/opportunities/${newId()}/verify`, check)).status).toBe(
      404,
    );
  });

  it('unverify needs a reason and a verified listing; audited', async () => {
    const id = await draft();
    expect(
      (await send(curator, `/curation/opportunities/${id}/unverify`, { reason: 'Deadline moved' }))
        .status,
    ).toBe(409);
    await send(curator, `/curation/opportunities/${id}/verify`, check);
    expect((await send(curator, `/curation/opportunities/${id}/unverify`)).status).toBe(422);
    const res = await send(curator, `/curation/opportunities/${id}/unverify`, {
      reason: 'Deadline moved',
    });
    expect(res.body.data).toMatchObject({ verificationStatus: 'unverified', verifiedAt: null });
    await expectAudited(container, 'opportunity.verification.unverify', id, {
      reason: 'Deadline moved',
    });
  });
});

describe('REQUIRE_SECOND_CURATOR', () => {
  it('off (the default): the creator can verify', async () => {
    const id = await draft();
    expect((await send(curator, `/curation/opportunities/${id}/verify`, check)).status).toBe(200);
  });

  it('on: the creator and the last editor cannot; another curator can', async () => {
    const own = await signInAs(strict.app, strict.container, curator.user);
    const second = await signInAs(strict.app, strict.container, other.user);
    const id = await draft();
    const refused = await send(own, `/curation/opportunities/${id}/verify`, check);
    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe('SECOND_CURATOR_REQUIRED');
    // The other curator edits it, so now they're the last editor.
    await other.agent
      .patch(`/api/v1/curation/opportunities/${id}`)
      .set('X-CSRF-Token', other.csrf)
      .send({ fields: { ...fields, title: 'Green Seed Grant 2027' } })
      .expect(200);
    expect((await send(second, `/curation/opportunities/${id}/verify`, check)).status).toBe(403);
    const third = await signInAs(
      strict.app,
      strict.container,
      await createVerifiedUser(container, { roles: ['member', 'curator'] }),
    );
    expect((await send(third, `/curation/opportunities/${id}/verify`, check)).status).toBe(200);
  });
});

describe('admin verifications and spot checks', () => {
  it('lists verifications newest first, by curator, with names; curators are 403', async () => {
    const a = await draft();
    await send(curator, `/curation/opportunities/${a}/verify`, check);
    clock.advance(1_000);
    await send(other, `/curation/opportunities/${a}/verify`, {
      ...check,
      method: 'contacted_organization',
    });
    const all = await admin.agent.get('/api/v1/admin/opportunity-verifications').expect(200);
    expect(
      all.body.data.map((r: { curator: { displayName: string } }) => r.curator.displayName),
    ).toEqual(['Dawit', 'Hana']);
    const mine = await admin.agent
      .get(`/api/v1/admin/opportunity-verifications?curatorId=${curator.user.id}`)
      .expect(200);
    expect(mine.body.data).toHaveLength(1);
    expect(mine.body.data[0]).toMatchObject({
      opportunity: { id: a, title: 'Green Seed Grant' },
      method: 'official_source_page',
      spotCheck: null,
    });
    expect((await curator.agent.get('/api/v1/admin/opportunity-verifications')).status).toBe(403);
  });

  it('records a spot check (pass or fail), audited with its note; admins only', async () => {
    const id = await draft();
    await send(curator, `/curation/opportunities/${id}/verify`, check);
    const [row] = (await admin.agent.get('/api/v1/admin/opportunity-verifications').expect(200))
      .body.data;
    expect(
      (
        await send(curator, `/admin/opportunity-verifications/${row.id}/spot-check`, {
          result: 'pass',
        })
      ).status,
    ).toBe(403);
    const res = await send(admin, `/admin/opportunity-verifications/${row.id}/spot-check`, {
      result: 'fail',
      note: 'Benefits differ from the call page.',
    });
    expect(res.status).toBe(204);
    await expectAudited(container, 'opportunity.verification.spot_check', row.id, {
      reason: 'Benefits differ from the call page.',
      metadata: { result: 'fail', opportunityId: id },
    });
    const [after] = (await admin.agent.get('/api/v1/admin/opportunity-verifications').expect(200))
      .body.data;
    expect(after.spotCheck).toEqual({ result: 'fail', at: clock.now().toISOString() });
    expect(
      (
        await send(admin, `/admin/opportunity-verifications/${newId()}/spot-check`, {
          result: 'pass',
        })
      ).status,
    ).toBe(404);
  });
});
