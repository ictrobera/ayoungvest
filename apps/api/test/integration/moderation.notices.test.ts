import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { startJobs } from '../../src/jobs/runner.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { clearCounters } from '../helpers/rate-limit.js';

// PP1.11-S04c: the owner's notices and essential emails (TRS-05; D-473, D-482), through the
// outbox and the email.send worker (fake mailer). Auto-hide is on for posts at 3 reporters here.
process.env.AUTO_HIDE_THRESHOLDS = 'post=3';
const { app, container, clock, mailer } = buildTestApp({ jobScope: `test-${randomUUID()}` });
delete process.env.AUTO_HIDE_THRESHOLDS;
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function settle(emails: number) {
  const start = Date.now();
  while (
    (await prisma.outboxEvent.count({ where: { dispatchedAt: null } })) > 0 ||
    mailer.sent.length < emails
  ) {
    if (Date.now() - start > 8_000) throw new Error('timed out');
    await sleep(25);
  }
  await sleep(300); // nothing more arrives
}

async function client(...roles: ('moderator' | 'admin')[]): Promise<Client> {
  const user = await createVerifiedUser(container, { roles: ['member', ...roles] });
  return signInAs(app, container, user);
}
async function seedPost(authorId: string) {
  const id = newId();
  await prisma.post.create({
    data: { id, authorId, body: 'Buy now', category: 'progress', createdAt: clock.now() },
  });
  return id;
}
async function report(postId: string) {
  const c = await client();
  await c.agent
    .post('/api/v1/reports')
    .set('X-CSRF-Token', c.csrf)
    .send({ targetType: 'post', targetId: postId, reason: 'spam' })
    .expect(201);
}
const act = (c: Client, caseId: string, body: Record<string, unknown>) =>
  c.agent.post(`/api/v1/moderation/cases/${caseId}/actions`).set('X-CSRF-Token', c.csrf).send(body);
const notices = async (owner: Client) =>
  (await owner.agent.get('/api/v1/notifications').expect(200)).body.data as {
    type: string;
    data: Record<string, string>;
    target: { href: string } | null;
  }[];

let owner: Client;
let postId: string;
let caseId: string;
beforeAll(() => void startJobs(container));
beforeEach(async () => {
  await truncateAll(prisma);
  await clearCounters(container.prisma, 'rl');
  clock.set(new Date());
  owner = await signInAs(app, container, await createVerifiedUser(container));
  postId = await seedPost(owner.user.id);
  await report(postId);
  caseId = (await prisma.moderationCase.findFirstOrThrow()).id;
  await settle(0);
  mailer.clear();
});
afterAll(() => container.lifecycle.shutdown());

describe('[TRS-05] the owner is told', () => {
  it('a hide + warning: two notices with the reason code and appeal links, two emails', async () => {
    const res = await act(await client('moderator'), caseId, {
      action: 'hide_content',
      reason: 'Spam links, see case 12',
      reasonCode: 'spam',
      alsoWarn: true,
    }).expect(201);
    const [hideId] = res.body.data.actionIds as string[];
    await settle(2);
    const mine = await notices(owner);
    expect(mine.map((n) => n.type).sort()).toEqual([
      'moderation.content_hidden',
      'moderation.warning',
    ]);
    const hidden = mine.find((n) => n.type === 'moderation.content_hidden')!;
    expect(hidden).toMatchObject({
      data: { reasonCode: 'spam' },
      target: { href: `/appeals/${hideId}` },
    });
    expect(mailer.sent.map((m) => m.subject).sort()).toEqual([
      'Some of your AyoungVest content was hidden',
      'You received a warning on AyoungVest',
    ]);
    const email = mailer.sent.find((m) => m.subject.includes('hidden'))!;
    expect(email.to).toBe(owner.user.email);
    expect(email.text).toContain('because of spam or scams');
    expect(email.text).toContain(`/appeals/${hideId}`);
    expect(email.text).toContain('/legal/conduct');
    expect(email.text).toContain('within 30 days');
    expect(email.text).not.toContain('case 12'); // the written reason stays internal (D-482)
  });

  it('a restore: an in-app notice linking to the item, no email; a dismissal: nothing', async () => {
    await prisma.post.update({
      where: { id: postId },
      data: { moderationStatus: 'hidden', hiddenBy: 'moderation' },
    });
    const mod = await client('moderator');
    await act(mod, caseId, {
      action: 'restore_content',
      reason: 'Fine after all',
      reasonCode: 'spam',
    }).expect(201);
    await settle(0);
    expect(await notices(owner)).toMatchObject([
      { type: 'moderation.content_restored', target: { href: `/posts/${postId}` } },
    ]);
    expect(mailer.sent).toHaveLength(0);

    const other = await seedPost(owner.user.id);
    await report(other);
    const open = await prisma.moderationCase.findFirstOrThrow({ where: { status: 'open' } });
    await act(mod, open.id, { action: 'dismiss', reason: 'Not a violation' }).expect(201);
    await settle(0);
    expect(await notices(owner)).toHaveLength(1);
    expect(mailer.sent).toHaveLength(0);
  });

  it('the automatic hide: "hidden while moderators review", with the email (D-473)', async () => {
    await report(postId);
    await report(postId);
    await settle(1);
    expect((await notices(owner))[0]).toMatchObject({ type: 'moderation.content_auto_hidden' });
    expect(mailer.sent[0]!.subject).toBe(
      'Some of your AyoungVest content is hidden while we review it',
    );
    expect(mailer.sent[0]!.text).toContain(
      'Several people reported some of your content for spam or scams',
    );
  });
});
