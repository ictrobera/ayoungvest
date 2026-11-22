import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.10-S01a: the Opportunity Hub tables against PostgreSQL: defaults, one domain per source
// (A-3), one save per member and listing, unique tags, and what goes with a listing, a source
// and an account.
const { container } = buildTestApp();
const { prisma } = container;
const now = new Date();
let curator: string;
let member: string;

async function seedSource(domain = 'example.org') {
  const id = newId();
  await prisma.opportunitySource.create({
    data: {
      id,
      name: 'Example Foundation',
      createdBy: curator,
      createdAt: now,
      domains: { create: [{ domain }] },
    },
  });
  return id;
}

async function seedListing(sourceId: string | null = null) {
  const id = newId();
  await prisma.opportunity.create({
    data: {
      id,
      title: 'Green Seed Grant',
      organizationName: 'Example Foundation',
      type: 'grant',
      sourceId,
      sourceUrl: 'https://example.org/calls/green-seed',
      sourceUrlNormalized: 'https://example.org/calls/green-seed',
      deadlineAt: new Date('2027-01-31T20:59:59Z'),
      deadlineTimezone: 'Africa/Nairobi',
      deadlineDateOnly: true,
      lastCheckedAt: now,
      lastCheckedBy: curator,
      createdBy: curator,
      updatedBy: curator,
      createdAt: now,
      tags: {
        create: [
          { kind: 'geography', code: 'east_africa' },
          { kind: 'sector', code: 'agritech' },
          { kind: 'stage', code: 'idea' },
        ],
      },
    },
  });
  return id;
}

beforeEach(async () => {
  await truncateAll(prisma);
  curator = (await createVerifiedUser(container)).id;
  member = (await createVerifiedUser(container)).id;
});
afterAll(() => container.lifecycle.shutdown());

describe('opportunity tables', () => {
  it('defaults: a normal, visible, unverified draft with nothing unconfirmed', async () => {
    const listing = await prisma.opportunity.findUniqueOrThrow({
      where: { id: await seedListing() },
    });
    expect(listing).toMatchObject({
      status: 'draft',
      verificationStatus: 'unverified',
      reviewState: 'normal',
      hidden: false,
      isRolling: false,
      unconfirmedFields: [],
      closedAt: null,
    });
    const source = await prisma.opportunitySource.findUniqueOrThrow({
      where: { id: await seedSource() },
    });
    expect(source.permittedUse).toBe('unknown');
  });

  it('a domain belongs to one source only (A-3)', async () => {
    await seedSource('example.org');
    await expect(seedSource('example.org')).rejects.toThrow();
  });

  it('one save per member and listing; tags are unique per listing', async () => {
    const opportunityId = await seedListing();
    const save = { userId: member, opportunityId, createdAt: now };
    await prisma.savedOpportunity.create({ data: save });
    await expect(prisma.savedOpportunity.create({ data: save })).rejects.toThrow();
    await expect(
      prisma.opportunityTag.create({ data: { opportunityId, kind: 'sector', code: 'agritech' } }),
    ).rejects.toThrow();
    // The same code under another kind is a different tag.
    await prisma.opportunityTag.create({
      data: { opportunityId, kind: 'stage', code: 'prototype' },
    });
  });

  it('a listing takes its tags, verifications and saves with it', async () => {
    const opportunityId = await seedListing();
    await prisma.opportunityVerification.create({
      data: {
        id: newId(),
        opportunityId,
        curatorId: curator,
        method: 'official_source_page',
        note: 'All fields checked.',
        createdAt: now,
      },
    });
    await prisma.savedOpportunity.create({
      data: { userId: member, opportunityId, createdAt: now },
    });
    await prisma.opportunity.delete({ where: { id: opportunityId } });
    expect(await prisma.opportunityTag.count()).toBe(0);
    expect(await prisma.opportunityVerification.count()).toBe(0);
    expect(await prisma.savedOpportunity.count()).toBe(0);
  });

  it("a source with listings can't be deleted; without them it takes its domains", async () => {
    const sourceId = await seedSource();
    const listing = await seedListing(sourceId);
    await expect(prisma.opportunitySource.delete({ where: { id: sourceId } })).rejects.toThrow();
    await prisma.opportunity.delete({ where: { id: listing } });
    await prisma.opportunitySource.delete({ where: { id: sourceId } });
    expect(await prisma.opportunitySourceDomain.count()).toBe(0);
  });

  it("a member's account takes their saves; the curator's listings stay", async () => {
    const opportunityId = await seedListing();
    await prisma.savedOpportunity.create({
      data: { userId: member, opportunityId, createdAt: now },
    });
    await prisma.user.delete({ where: { id: member } });
    await prisma.user.delete({ where: { id: curator } });
    expect(await prisma.savedOpportunity.count()).toBe(0);
    expect(await prisma.opportunity.count()).toBe(1);
  });
});
