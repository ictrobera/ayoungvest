import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { startJobs } from '../../src/jobs/runner.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { clearCounters } from '../helpers/rate-limit.js';

// PP1.12-S05a (SRS §5.3, LEG-01; D-545): members submit data-subject requests (5 a day) and see
// their own with the resolution; admins work through the queue (due in 30 days, overdue flagged)
// and decide; emails on receipt and decision; both sides audited.
const { app, container, clock, mailer } = buildTestApp({ jobScope: `test-${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
const DAY = 86_400_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function settle(emails: number) {
  const start = Date.now();
  while (mailer.sent.length < emails) {
    if (Date.now() - start > 8_000) throw new Error(`timed out; sent=${mailer.sent.length}`);
    await sleep(25);
  }
}
const submit = (c: Client, body: Record<string, unknown>) =>
  c.agent.post('/api/v1/me/data-requests').set('X-CSRF-Token', c.csrf).send(body);
const decide = (c: Client, id: string, body: Record<string, unknown>) =>
  c.agent.patch(`/api/v1/admin/data-requests/${id}`).set('X-CSRF-Token', c.csrf).send(body);
const restrict = { type: 'restrict', details: 'Please stop using my data for suggestions.' };

let member: Client;
let admin: Client;
beforeAll(() => void startJobs(container));
beforeEach(async () => {
  await truncateAll(prisma);
  await clearCounters(container.prisma, 'rl');
  clock.set(new Date());
  mailer.clear();
  const m = await createVerifiedUser(container, { displayName: 'Abebe' });
  member = await signInAs(app, container, m);
  admin = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { roles: ['member', 'admin'] }),
  );
});
afterAll(() => container.lifecycle.shutdown());

describe('[SRS §5.3] data-subject requests', () => {
  it('a member asks; it is due in 30 days, emailed, audited and listed', async () => {
    await submit(member, { type: 'access', details: 'Send me everything please' }).expect(422);
    await submit(member, { type: 'object', details: 'short' }).expect(422);
    const res = await submit(member, restrict).expect(201);
    expect(res.body.data).toMatchObject({ type: 'restrict', status: 'open', resolution: null });
    expect(new Date(res.body.data.dueAt).getTime()).toBe(clock.now().getTime() + 30 * DAY);
    await settle(1);
    expect(mailer.sent[0]!.subject).toBe('We received your AyoungVest data request');
    expect(mailer.sent[0]!.text).toMatch(/reference [0-9A-F]{8}\)/);
    expect(await prisma.auditEvent.count({ where: { action: 'privacy.request.create' } })).toBe(1);
    const mine = await member.agent.get('/api/v1/me/data-requests').expect(200);
    expect(mine.headers['cache-control']).toBe('no-store');
    expect(mine.body.data).toHaveLength(1);
  });

  it('allows 5 a day per account', async () => {
    for (let i = 0; i < 5; i += 1) await submit(member, restrict).expect(201);
    await submit(member, restrict).expect(429);
  });

  it('admins see the queue oldest due first, with who asked and what is overdue', async () => {
    const first = (await submit(member, restrict).expect(201)).body.data.id as string;
    clock.advance(DAY);
    await submit(member, { type: 'correct', details: 'My city is wrong on my profile.' }).expect(
      201,
    );
    await member.agent.get('/api/v1/admin/data-requests').expect(403);
    const queue = await admin.agent.get('/api/v1/admin/data-requests').expect(200);
    expect(queue.body.data.map((r: { type: string }) => r.type)).toEqual(['restrict', 'correct']);
    expect(queue.body.data[0]).toMatchObject({
      id: first,
      overdue: false,
      user: { displayName: 'Abebe', email: expect.stringContaining('@') },
    });
    clock.advance(29.5 * DAY);
    admin = await signInAs(app, container, admin.user); // the old session has expired by now
    const overdue = await admin.agent.get('/api/v1/admin/data-requests?overdue=true').expect(200);
    expect(overdue.body.data).toEqual([expect.objectContaining({ id: first, overdue: true })]);
  });

  it('an admin decides with a resolution the person sees; a decided request stays closed', async () => {
    const id = (await submit(member, restrict).expect(201)).body.data.id as string;
    await settle(1);
    await decide(admin, id, { status: 'in_progress' }).expect(200);
    await decide(admin, id, { status: 'rejected' }).expect(422); // a decision needs a reason
    const res = await decide(admin, id, {
      status: 'completed',
      resolution: 'We turned off suggestions for your account.',
    }).expect(200);
    expect(res.body.data).toMatchObject({ status: 'completed' });
    await settle(2);
    expect(mailer.sent[1]!.subject).toBe('Your AyoungVest data request is done');
    expect(mailer.sent[1]!.text).toContain(
      'Our answer: We turned off suggestions for your account.',
    );
    const mine = await member.agent.get('/api/v1/me/data-requests').expect(200);
    expect(mine.body.data[0]).toMatchObject({
      status: 'completed',
      resolution: 'We turned off suggestions for your account.',
    });
    expect((await decide(admin, id, { status: 'in_progress' }).expect(409)).body.error.code).toBe(
      'DATA_REQUEST_CLOSED',
    );
    expect(await prisma.auditEvent.count({ where: { action: 'privacy.request.decide' } })).toBe(2);
    expect(mailer.sent).toHaveLength(2); // "in progress" sends nothing
  });
});
