import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { seedLegalDocuments } from '../../src/modules/identity/infrastructure/legal-documents.seed.js';
import { PrismaEmailRecipients } from '../../src/modules/identity/infrastructure/prisma-email-recipients.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { truncateAll } from '../helpers/db.js';

// PP1.1-S01: identity tables, legal document seed and GET /legal/current, EmailRecipients (D-184).
const { app, container } = buildTestApp();
const { prisma } = container;
const t0 = new Date('2026-01-01T00:00:00.000Z');

const user = (email: string, extra: Record<string, unknown> = {}) =>
  prisma.user.create({
    data: { id: newId(), email, emailNormalized: email.trim().toLowerCase(), ...extra },
  });

beforeEach(() => truncateAll(prisma));
afterAll(() => prisma.$disconnect());

describe('identity schema (PP1.1-S01)', () => {
  it('normalized email is unique', async () => {
    await user('A@example.com');
    await expect(user('a@example.com')).rejects.toThrow();
  });

  it('deleting a user removes its roles, sessions, tokens, consents, profile and activity days', async () => {
    const u = await user('cascade@example.com');
    await prisma.userRole.create({ data: { userId: u.id, role: 'admin' } });
    await prisma.session.create({
      data: {
        id: newId(),
        tokenHash: 's1',
        userId: u.id,
        csrfToken: 'c',
        lastSeenAt: t0,
        expiresAt: t0,
      },
    });
    await prisma.authToken.create({
      data: { id: newId(), userId: u.id, purpose: 'email_verify', tokenHash: 't1', expiresAt: t0 },
    });
    await prisma.consent.create({
      data: { id: newId(), userId: u.id, kind: 'terms', grantedAt: t0 },
    });
    await prisma.profile.create({ data: { userId: u.id, displayName: 'Cascade' } });
    await prisma.userActivityDay.create({ data: { userId: u.id, day: '2026-01-01' } });
    await prisma.user.delete({ where: { id: u.id } });
    const counts = await Promise.all([
      prisma.userRole.count(),
      prisma.session.count(),
      prisma.authToken.count(),
      prisma.consent.count(),
      prisma.profile.count(),
      prisma.userActivityDay.count(),
    ]);
    expect(counts).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it('one activity row per user per day', async () => {
    const u = await user('day@example.com');
    await prisma.userActivityDay.create({ data: { userId: u.id, day: '2026-01-01' } });
    await expect(
      prisma.userActivityDay.create({ data: { userId: u.id, day: '2026-01-01' } }),
    ).rejects.toThrow();
  });
});

describe('legal documents (PP1.1-S01, LEG-04)', () => {
  it('the seed is idempotent: four v0 documents, publication dates kept on re-run', async () => {
    await seedLegalDocuments(prisma, t0, newId);
    await seedLegalDocuments(prisma, new Date('2026-02-01T00:00:00.000Z'), newId);
    const rows = await prisma.legalDocument.findMany({ orderBy: { type: 'asc' } });
    expect(rows.map((r) => [r.type, r.version, r.locale, r.url])).toEqual([
      ['terms', '0', 'en', '/legal/terms'],
      ['privacy', '0', 'en', '/legal/privacy'],
      ['code_of_conduct', '0', 'en', '/legal/conduct'],
      ['ip_notice', '0', 'en', '/legal/ip'],
    ]);
    expect(rows.every((r) => r.publishedAt.getTime() === t0.getTime())).toBe(true);
  });

  it('GET /api/v1/legal/current is public and lists the four current versions', async () => {
    await seedLegalDocuments(prisma, t0, newId);
    const res = await request(app).get('/api/v1/legal/current');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(4);
    expect(res.body.data).toContainEqual({ type: 'terms', version: '0', url: '/legal/terms' });
  });

  it('a newer version supersedes v0; an unpublished locale falls back to English', async () => {
    await seedLegalDocuments(prisma, t0, newId);
    await prisma.legalDocument.create({
      data: {
        id: newId(),
        type: 'terms',
        version: '1',
        locale: 'en',
        url: '/legal/terms',
        publishedAt: new Date('2026-03-01T00:00:00.000Z'),
      },
    });
    const res = await request(app).get('/api/v1/legal/current?locale=am');
    expect(res.status).toBe(200);
    expect(res.body.data).toContainEqual({ type: 'terms', version: '1', url: '/legal/terms' });
    expect(res.body.data).toHaveLength(4);
  });
});

describe('EmailRecipients from the users table (PP1.1-S01, D-184)', () => {
  const recipients = new PrismaEmailRecipients(prisma);

  it('returns the current address, whether it is verified, and the account state', async () => {
    const u = await user('Person@Example.com', { emailVerifiedAt: t0 });
    expect(await recipients.lookup(u.id)).toEqual({
      email: 'Person@Example.com',
      verified: true,
      accountState: 'active',
    });
  });

  it('banned counts as suspended and pending deletion as deleted; unknown users → null', async () => {
    const banned = await user('banned@example.com', { status: 'banned' });
    const leaving = await user('leaving@example.com', { status: 'pending_deletion' });
    expect((await recipients.lookup(banned.id))?.accountState).toBe('suspended');
    expect((await recipients.lookup(leaving.id))?.accountState).toBe('deleted');
    expect(await recipients.lookup('no-such-user')).toBeNull();
  });
});
