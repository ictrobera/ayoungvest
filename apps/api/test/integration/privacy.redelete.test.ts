import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { startJobs } from '../../src/jobs/runner.js';
import { privacyRedelete } from '../../src/scripts/privacy-redelete.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.14-Y9 (D-682; restore.md A4): after a restore, `privacy:redelete` deletes again, at once and
// without any email to the member, the accounts whose owners had deleted them after the backup:
// one the backup knew as waiting for its purge, and one it had as active (the request came later).
const { container, clock, mailer } = buildTestApp({ jobScope: `test-${randomUUID()}` });
const { prisma } = container;
const OPERATOR = ['--operator', 'Sabona, restore drill'];
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Lets the job runner send anything queued, then returns what went out. */
async function settled() {
  const start = Date.now();
  while ((await prisma.outboxEvent.count({ where: { dispatchedAt: null } })) > 0) {
    if (Date.now() - start > 8_000) throw new Error('outbox never emptied');
    await sleep(25);
  }
  await sleep(300);
  return mailer.sent;
}

beforeAll(() => startJobs(container));
beforeEach(async () => {
  await truncateAll(prisma);
  clock.set(new Date());
  mailer.clear();
});
afterAll(() => container.lifecycle.shutdown());

describe('privacy:redelete after a restore (D-682)', () => {
  it('purges an account the backup had waiting for its purge, now and without email', async () => {
    const user = await createVerifiedUser(container, { email: 'Waiting@Example.com' });
    const deletionId = newId();
    await prisma.accountDeletion.create({
      data: {
        id: deletionId,
        userId: user.id,
        status: 'scheduled',
        requestedAt: clock.now(),
        confirmedAt: clock.now(),
        purgeAfter: new Date(clock.now().getTime() + 10 * 86_400_000),
        cancelTokenHash: 'restored-cancel-hash',
      },
    });

    const out = await privacyRedelete(container, ['--email', ' waiting@example.COM ', ...OPERATOR]);
    expect(out).toBe('waiting@example.com: deleted again, no email');

    const deletion = await prisma.accountDeletion.findUniqueOrThrow({ where: { id: deletionId } });
    expect(deletion.status).toBe('purged');
    expect(deletion.cancelTokenHash).toBeNull();
    const after = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(after.status).toBe('deleted');
    expect(after.email).not.toContain('waiting');
    const audit = await prisma.auditEvent.findFirst({
      where: { action: 'account.deletion.restore_redo', targetId: user.id },
    });
    expect(audit?.metadata).toMatchObject({ deletionId, operator: 'Sabona, restore drill' });
    expect(await settled()).toEqual([]);
  });

  it('purges an account the backup had as active, with a new deletion record', async () => {
    const user = await createVerifiedUser(container, { email: 'later@example.com' });
    const out = await privacyRedelete(container, ['--email', 'later@example.com', ...OPERATOR]);
    expect(out).toBe('later@example.com: deleted again, no email');
    const deletions = await prisma.accountDeletion.findMany({ where: { userId: user.id } });
    expect(deletions.map((d) => d.status)).toEqual(['purged']);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).status).toBe(
      'deleted',
    );
    expect(await settled()).toEqual([]);
  });

  it('changes nothing on a dry run, and skips addresses with no account left', async () => {
    const user = await createVerifiedUser(container, { email: 'kept@example.com' });
    const dry = await privacyRedelete(container, [
      '--email',
      'kept@example.com',
      '--email',
      'gone@example.com',
      '--dry-run',
      ...OPERATOR,
    ]);
    expect(dry).toBe(
      `kept@example.com: would delete ${user.id}\ngone@example.com: no account (nothing to do)`,
    );
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).status).toBe('active');
    expect(await prisma.accountDeletion.count()).toBe(0);
    await expect(privacyRedelete(container, ['--email', 'kept@example.com'])).rejects.toThrow(
      'usage',
    );
  });
});
