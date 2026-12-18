import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { registerOutboxHandlers } from '../../src/jobs/index.js';
import { opportunityImport } from '../../src/modules/opportunities/index.js';
import { newId } from '../../src/shared/domain/ids.js';
import { OutboxDispatcher, OutboxHandlerRegistry } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { expectAudited } from '../helpers/audit.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.10-S03a (C-6, LEG-05, TRS-06, SEC-01; D-422 A-3, A-9): the sources register. Domains are
// normalized and belong to one source; marking a source "not permitted" moves its open listings
// back to drafts, tells the other curators and is audited; switching back republishes nothing.
const clock = new FakeClock(new Date('2026-12-01T09:00:00Z'));
const { app, container } = buildTestApp({ clock, jobScope: `test-${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let curator: Client;
let colleague: Client;
let member: Client;
const quiet = { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} };
const registry = new OutboxHandlerRegistry();
const dispatcher = new OutboxDispatcher({
  prisma,
  registry,
  clock,
  logger: quiet,
  errorReporter: { captureException: () => {}, flush: async () => {} },
  random: () => 0.5,
});
const deliver = async () => {
  while ((await dispatcher.pollOnce()) > 0);
};

const source = {
  name: 'Example Foundation',
  domains: ['Example.org', 'apply.example.org'],
  permittedUse: 'link_and_summary',
  termsUrl: 'https://example.org/terms',
  termsNote: 'Linking and short summaries allowed.',
  termsCheckedAt: '2026-11-25',
};
const post = (client: Client, body: object) =>
  client.agent.post('/api/v1/curation/sources').set('X-CSRF-Token', client.csrf).send(body);
const patch = (client: Client, id: string, body: object) =>
  client.agent.patch(`/api/v1/curation/sources/${id}`).set('X-CSRF-Token', client.csrf).send(body);

async function openListing(sourceId: string) {
  const res = await curator.agent
    .post('/api/v1/curation/opportunities')
    .set('X-CSRF-Token', curator.csrf)
    .send({
      fields: {
        title: `Grant ${randomUUID().slice(0, 6)}`,
        organizationName: 'Example Foundation',
        type: 'grant',
        sourceId,
        sourceUrl: `https://apply.example.org/${randomUUID()}`,
        eligibleGeography: ['global'],
        sectors: ['agritech'],
        stages: ['idea'],
        deadline: null,
        deadlineTimezone: null,
        rolling: true,
      },
    });
  const id = res.body.data.id as string;
  await curator.agent
    .post(`/api/v1/curation/opportunities/${id}/publish`)
    .set('X-CSRF-Token', curator.csrf)
    .expect(200);
  return id;
}

beforeAll(() => registerOutboxHandlers(registry, container));
beforeEach(async () => {
  await truncateAll(prisma);
  curator = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { roles: ['member', 'curator'], displayName: 'Hana' }),
  );
  colleague = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { roles: ['member', 'curator'] }),
  );
  member = await signInAs(app, container, await createVerifiedUser(container));
});
afterAll(() => container.lifecycle.shutdown());

describe('[SEC-01] authorization', () => {
  it('visitors 401, members 403', async () => {
    expect((await asVisitor(app).get('/api/v1/curation/sources')).status).toBe(401);
    expect((await member.agent.get('/api/v1/curation/sources')).status).toBe(403);
    expect((await post(member, source)).status).toBe(403);
  });
});

describe('register and edit', () => {
  it('registers a source with lowercase domains, audited; lists and finds it', async () => {
    const res = await post(curator, source);
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      domains: ['apply.example.org', 'example.org'],
      permittedUse: 'link_and_summary',
      termsCheckedAt: '2026-11-25',
      listingCount: 0,
    });
    const id = res.body.data.id as string;
    await expectAudited(container, 'opportunity.source.create', id, { actorId: curator.user.id });
    const found = await curator.agent.get('/api/v1/curation/sources?q=apply.example').expect(200);
    expect(found.body.data.map((s: { id: string }) => s.id)).toEqual([id]);
    // Names match in any case on both databases (D-652): the search and the import's lookup.
    const named = await curator.agent.get('/api/v1/curation/sources?q=EXAMPLE%20fOUNDATION');
    expect(named.body.data.map((s: { id: string }) => s.id)).toEqual([id]);
    expect(await opportunityImport(container).sourceIdByName('example FOUNDATION')).toBe(id);
    expect((await curator.agent.get(`/api/v1/curation/sources/${newId()}`)).status).toBe(404);
  });

  it('a domain belongs to one source only (409 with the taken domains)', async () => {
    const first = (await post(curator, source)).body.data.id as string;
    const taken = await post(curator, {
      ...source,
      name: 'Other',
      domains: ['other.org', 'EXAMPLE.org'],
    });
    expect(taken.status).toBe(409);
    expect(taken.body.error).toMatchObject({
      code: 'SOURCE_DOMAIN_TAKEN',
      details: { domains: ['example.org'] },
    });
    // Its own domains don't count against it when editing.
    expect((await patch(curator, first, { ...source, termsNote: 'Rechecked.' })).status).toBe(200);
    await expectAudited(container, 'opportunity.source.update', first, {
      metadata: { fields: ['termsNote'] },
    });
  });

  it('rejects schemes, paths and www. in domains', async () => {
    expect((await post(curator, { ...source, domains: ['https://example.org'] })).status).toBe(422);
    expect((await post(curator, { ...source, domains: ['www.example.org'] })).status).toBe(422);
  });
});

describe('not permitted (C-6, LEG-05)', () => {
  it('moves open listings back to drafts, audited, and tells the other curators', async () => {
    const sourceId = (await post(curator, source)).body.data.id as string;
    const listing = await openListing(sourceId);
    const res = await patch(curator, sourceId, { ...source, permittedUse: 'not_permitted' });
    expect(res.status).toBe(200);
    expect((await prisma.opportunity.findUniqueOrThrow({ where: { id: listing } })).status).toBe(
      'draft',
    );
    await expectAudited(container, 'opportunity.listing.unpublish', listing, {
      metadata: { reason: 'source_not_permitted', sourceId },
    });

    await deliver();
    const [note] = (await colleague.agent.get('/api/v1/notifications').expect(200)).body.data;
    expect(note).toMatchObject({
      type: 'opportunity.source_not_permitted',
      target: { type: 'opportunity_source', id: sourceId, label: 'Example Foundation' },
    });
    // The curator who made the change isn't told about it.
    expect((await curator.agent.get('/api/v1/notifications').expect(200)).body.data).toEqual([]);
  });

  it('switching back republishes nothing (A-9); the listing then cannot publish while not permitted', async () => {
    const sourceId = (await post(curator, source)).body.data.id as string;
    const listing = await openListing(sourceId);
    await patch(curator, sourceId, { ...source, permittedUse: 'not_permitted' });
    const blocked = await curator.agent
      .post(`/api/v1/curation/opportunities/${listing}/publish`)
      .set('X-CSRF-Token', curator.csrf);
    expect(blocked.body.error.details.problems).toEqual(['SOURCE_NOT_PERMITTED']);
    await patch(curator, sourceId, source);
    expect((await prisma.opportunity.findUniqueOrThrow({ where: { id: listing } })).status).toBe(
      'draft',
    );
  });
});
