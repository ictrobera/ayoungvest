import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { Argon2PasswordHasher } from '../../src/modules/identity/infrastructure/argon2.hasher.js';
import { checkAccount, setAccountPassword } from '../../src/scripts/account-password.js';
import { createAdmin } from '../../src/scripts/create-admin.js';
import { REQUEUE_LIMIT, requeueOutbox } from '../../src/scripts/outbox-requeue.js';
import { MAX_ATTEMPTS } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { expectAudited } from '../helpers/audit.js';
import { createVerifiedUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.2-S02: the operator commands admin:create (T7) and outbox:requeue (D-180, D-252).
const { app, container } = buildTestApp();
const { prisma } = container;
const deps = {
  prisma,
  tx: container.tx as never,
  displayNames: container.displayNames as never,
  clock: container.clock,
};

let n = 0;
async function outboxEvent(attempts: number, dispatched = false) {
  const id = `evt-${++n}`;
  await prisma.outboxEvent.create({
    data: {
      id,
      type: 'UserSignedUp',
      payload: {},
      attempts,
      lastError: attempts > 0 ? 'smtp down' : null,
      lockedUntil: attempts >= MAX_ATTEMPTS ? new Date('2099-01-01') : null,
      dispatchedAt: dispatched ? new Date() : null,
    },
  });
  return id;
}

beforeEach(() => truncateAll(prisma));
afterAll(() => prisma.$disconnect());

describe('admin:create', () => {
  it('promotes the account given by --email', async () => {
    const user = await createVerifiedUser(container, { email: 'first@example.com' });
    expect(await createAdmin(deps, ['--email', 'first@example.com'])).toContain('is now an admin');
    await expectAudited(container, 'user.roles.set', user.id, { reason: 'bootstrap first admin' });
  });

  it('needs --email', async () => {
    await expect(createAdmin(deps, [])).rejects.toThrow('usage');
  });
});

describe('outbox:requeue', () => {
  it('resets one dead-lettered event and audits it with the reason', async () => {
    const dead = await outboxEvent(MAX_ATTEMPTS);
    const message = await requeueOutbox(deps, ['--id', dead, '--reason', 'smtp fixed']);
    expect(message).toBe('1 event(s) requeued.');
    expect(await prisma.outboxEvent.findUniqueOrThrow({ where: { id: dead } })).toMatchObject({
      attempts: 0,
      lastError: null,
      lockedUntil: null,
    });
    await expectAudited(container, 'outbox.events.requeue', dead, {
      reason: 'smtp fixed',
      actorId: null,
      metadata: { eventIds: [dead], count: 1 },
    });
  });

  it('--all-dead resets only dead events and writes one entry', async () => {
    const dead = [await outboxEvent(MAX_ATTEMPTS), await outboxEvent(MAX_ATTEMPTS + 2)];
    const pending = await outboxEvent(3);
    const sent = await outboxEvent(MAX_ATTEMPTS, true);
    await requeueOutbox(deps, ['--all-dead', '--reason', 'provider outage over']);
    expect((await prisma.outboxEvent.findUniqueOrThrow({ where: { id: pending } })).attempts).toBe(
      3,
    );
    expect((await prisma.outboxEvent.findUniqueOrThrow({ where: { id: sent } })).attempts).toBe(
      MAX_ATTEMPTS,
    );
    expect(await prisma.auditEvent.count()).toBe(1);
    await expectAudited(container, 'outbox.events.requeue', 'dead-letter', {
      metadata: { eventIds: dead, count: 2 },
    });
    expect(REQUEUE_LIMIT).toBe(500);
  });

  it('refuses a missing reason, both or neither selector, and a live event', async () => {
    const live = await outboxEvent(2);
    await expect(requeueOutbox(deps, ['--all-dead'])).rejects.toThrow('--reason');
    await expect(requeueOutbox(deps, ['--reason', 'because'])).rejects.toThrow('usage');
    await expect(
      requeueOutbox(deps, ['--id', live, '--all-dead', '--reason', 'because']),
    ).rejects.toThrow('usage');
    await expect(requeueOutbox(deps, ['--id', live, '--reason', 'because'])).rejects.toThrow(
      'not dead-lettered',
    );
    expect(await prisma.auditEvent.count()).toBe(0);
  });
});

// D-403: what sign-in looks at for one email, and a new password that ends the sessions.
describe('account-check and account-password', () => {
  it('reports the state, changes nothing on a check, and sets a password that signs in', async () => {
    const user = await createVerifiedUser(container, {
      email: 'founder@example.com',
      passwordHash: await new Argon2PasswordHasher().hash('the old passphrase'),
    });
    const before = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    const state = await checkAccount(deps, ['--check', '--email', ' Founder@Example.com ']);
    expect(state).toContain('status active');
    expect(state).toContain('email confirmed');
    expect(state).toContain('has a password');
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).passwordHash).toBe(
      before.passwordHash,
    );

    const result = await setAccountPassword(
      deps,
      ['--email', 'founder@example.com'],
      'a brand new passphrase',
    );
    expect(result).toContain('New password set');
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0);
    const signIn = (password: string) =>
      request(app)
        .post('/api/v1/auth/sign-in')
        .set('X-Forwarded-For', '203.0.113.60')
        .send({ email: 'founder@example.com', password });
    expect((await signIn('the old passphrase')).status).toBe(401);
    expect((await signIn('a brand new passphrase')).status).toBe(200);
  });

  it('refuses an unknown email, a short password and the e2e accounts', async () => {
    await expect(checkAccount(deps, ['--email', 'nobody@example.com'])).rejects.toThrow(
      /no account/,
    );
    await createVerifiedUser(container, { email: 'short@example.com' });
    await expect(
      setAccountPassword(deps, ['--email', 'short@example.com'], 'short'),
    ).rejects.toThrow(/10 to 128/);
    await expect(checkAccount(deps, ['--email', 'e2e-member@example.com'])).rejects.toThrow(/e2e/);
  });
});
