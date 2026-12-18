import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { auditService } from '../../src/modules/audit/index.js';
import type { Actor } from '../../src/shared/application/actor.js';
import type { TransactionRunner } from '../../src/shared/application/ports.js';
import { buildTestApp } from '../helpers/app.js';
import { expectAudited } from '../helpers/audit.js';
import { ownerDb, truncateAll, withoutAuditGuard } from '../helpers/db.js';

// PP1.2-S01 (TRS-06): the hash-chained audit log, written inside the caller's transaction and
// protected at the database level (D-251: the app role can't update or delete audit rows).
const { container } = buildTestApp();
const { prisma, tx } = container;
const audit = auditService(container);
const admin: Actor = {
  userId: 'u-admin',
  roles: ['member', 'admin'],
  emailVerified: true,
  status: 'active',
};

// Test setup only (D-254): 100 interactive transactions share the pool's 10 connections, and
// Prisma's default 2-second wait for a free connection can run out on a busy machine (seen once).
// This test waits longer; production keeps the defaults (PrismaTransactionRunner is unchanged).
const patientTx: TransactionRunner = {
  run: (fn) => prisma.$transaction((t) => fn(t as never), { maxWait: 30_000, timeout: 30_000 }),
};

const record = (targetId: string, reason = 'test', runner: TransactionRunner = tx) =>
  runner.run((t) =>
    audit.record(t, {
      actor: admin,
      action: 'user.roles.set',
      targetType: 'user',
      targetId,
      reason,
      metadata: { roles: ['member', 'curator'] },
    }),
  );

function owner() {
  const db = ownerDb();
  if (!db) throw new Error('MIGRATION_DATABASE_URL_TEST must be set (two-role setup, D-251)');
  return db;
}

beforeEach(() => truncateAll(prisma));
afterAll(() => prisma.$disconnect());

describe('AuditService.record', () => {
  it('[TRS-06] 100 concurrent records give seq 1..100 and a valid chain (T2)', async () => {
    await Promise.all(Array.from({ length: 100 }, (_, i) => record(`u-${i}`, 'test', patientTx)));
    const seqs = (await prisma.auditEvent.findMany({ orderBy: { seq: 'asc' } })).map((r) => r.seq);
    expect(seqs).toEqual(Array.from({ length: 100 }, (_, i) => BigInt(i + 1)));
    expect(await audit.verifyChain()).toEqual({ valid: true, checkedCount: 100 });
  });

  it('rolls back with the surrounding transaction', async () => {
    await expect(
      tx.run(async (t) => {
        await audit.record(t, {
          actor: admin,
          action: 'user.roles.set',
          targetType: 'user',
          targetId: 'u-1',
        });
        throw new Error('the action failed');
      }),
    ).rejects.toThrow('the action failed');
    expect(await prisma.auditEvent.count()).toBe(0);
    expect((await prisma.auditChainHead.findUniqueOrThrow({ where: { id: 1 } })).lastSeq).toBe(0n);
  });

  it('stores the actor, its highest staff role and the system actor (A-2)', async () => {
    const moderator: Actor = {
      ...admin,
      userId: 'u-mod',
      roles: ['member', 'curator', 'moderator'],
    };
    await tx.run((t) =>
      audit.record(t, {
        actor: moderator,
        action: 'report.case.close',
        targetType: 'report',
        targetId: 'r-1',
        reason: 'spam',
      }),
    );
    await tx.run((t) =>
      audit.record(t, {
        actor: 'system',
        action: 'user.roles.set',
        targetType: 'user',
        targetId: 'u-2',
      }),
    );
    const rows = await prisma.auditEvent.findMany({ orderBy: { seq: 'asc' } });
    expect(rows.map((r) => [r.actorId, r.actorRole])).toEqual([
      ['u-mod', 'moderator'],
      [null, 'system'],
    ]);
    await expectAudited(container, 'report.case.close', 'r-1', {
      reason: 'spam',
      actorId: 'u-mod',
    });
  });

  it('rejects personal data in metadata, members as actors and malformed actions', async () => {
    const member: Actor = { ...admin, roles: ['member'] };
    await expect(
      tx.run((t) =>
        audit.record(t, {
          actor: admin,
          action: 'user.roles.set',
          targetType: 'user',
          targetId: 'u',
          metadata: { before: { email: 'x@example.com' } },
        }),
      ),
    ).rejects.toThrow('before.email');
    await expect(
      tx.run((t) =>
        audit.record(t, {
          actor: member,
          action: 'user.roles.set',
          targetType: 'user',
          targetId: 'u',
        }),
      ),
    ).rejects.toThrow('Only staff');
    await expect(
      tx.run((t) =>
        audit.record(t, { actor: admin, action: 'RolesSet', targetType: 'user', targetId: 'u' }),
      ),
    ).rejects.toThrow('Invalid audit action');
    expect(await prisma.auditEvent.count()).toBe(0);
  });
});

describe('verifyChain detects tampering (TRS-06)', () => {
  beforeEach(async () => {
    for (let i = 1; i <= 10; i++) await record(`u-${i}`, `reason ${i}`);
  });

  it('an edited row', async () => {
    await withoutAuditGuard(async () => {
      await owner().query(`UPDATE audit_events SET reason = 'rewritten' WHERE seq = 5`);
    });
    expect(await audit.verifyChain()).toEqual({
      valid: false,
      firstBrokenSeq: '5',
      checkedCount: 4,
    });
  });

  it('a deleted middle row (gap)', async () => {
    await withoutAuditGuard(async () => {
      await owner().query('DELETE FROM audit_events WHERE seq = 7');
    });
    expect((await audit.verifyChain()).firstBrokenSeq).toBe('8');
  });

  it('a deleted newest row (head mismatch)', async () => {
    await withoutAuditGuard(async () => {
      await owner().query('DELETE FROM audit_events WHERE seq = 10');
    });
    expect(await audit.verifyChain()).toEqual({
      valid: false,
      firstBrokenSeq: '10',
      checkedCount: 9,
    });
  });
});

describe('append-only at the database level (D-251, D-651)', () => {
  it('the app role can insert but not update, delete or truncate audit rows', async () => {
    const [{ who }] = await prisma.$queryRawUnsafe<{ who: string }[]>('SELECT current_user AS who');
    // MySQL reports user@host (Y2).
    expect(who.split('@')[0], 'integration tests must connect as app_user (see .env.example)').toBe(
      'app_user',
    );
    await record('u-1');
    for (const sql of [
      "UPDATE audit_events SET reason = 'x'",
      'DELETE FROM audit_events',
      'TRUNCATE audit_events',
      'DELETE FROM audit_chain_head',
      "INSERT INTO audit_chain_head (id, last_seq, last_hash) VALUES (2, 0, 'x')",
    ]) {
      // PostgreSQL: revoked privileges. MySQL (D-651): the triggers, and no DROP for TRUNCATE.
      await expect(prisma.$executeRawUnsafe(sql), sql).rejects.toThrow(
        /permission denied|append-only|has one row|command denied/,
      );
    }
    expect(await audit.verifyChain()).toEqual({ valid: true, checkedCount: 1 });
  });
});
