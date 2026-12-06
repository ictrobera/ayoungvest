import { createHmac, randomUUID } from 'node:crypto';

import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { clearCounters } from '../helpers/rate-limit.js';

// PP1.11-S05c: IP blocks and account search restrictions (P1.9 commitment; D-489): admins only,
// audited, expiring; search answers 403 SEARCH_RESTRICTED with no reason or end time.
// One proxy hop, so X-Forwarded-For sets the IP (the setting is read at start).
process.env.TRUST_PROXY = '1';
const { app, container, clock } = buildTestApp({ jobScope: `test-${randomUUID()}` });
delete process.env.TRUST_PROXY;
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
const IP = '203.0.113.77';
const hashOf = (ip: string) =>
  createHmac('sha256', container.config.RATE_LIMIT_PEPPER)
    .update(`search-abuse:${ip}`)
    .digest('hex')
    .slice(0, 32);
const projects = (ip = IP) =>
  request(app).get('/api/v1/search/projects').set('X-Forwarded-For', ip);
const client = async (roles: ('member' | 'moderator' | 'admin')[] = ['member']) =>
  signInAs(app, container, await createVerifiedUser(container, { roles }), { ip: IP });
const send = (c: Client, method: 'post' | 'delete', url: string, body: object) =>
  c.agent[method](url).set('X-CSRF-Token', c.csrf).send(body);

beforeEach(async () => {
  await truncateAll(prisma);
  await clearCounters(container.prisma, 'rl');
  clock.set(new Date());
});
afterAll(() => container.lifecycle.shutdown());

describe('IP blocks', () => {
  it('admins only; the hash gets 403 until it ends or is lifted, other IPs are fine; audited', async () => {
    const block = { ipHash: hashOf(IP), hours: 2, reason: 'Scraping the Marketplace' };
    await send(
      await client(['member', 'moderator']),
      'post',
      '/api/v1/admin/search-abuse/ip-blocks',
      block,
    ).expect(403);
    const admin = await client(['member', 'admin']);
    await send(admin, 'post', '/api/v1/admin/search-abuse/ip-blocks', {
      ...block,
      hours: 721,
    }).expect(422);
    await send(admin, 'post', '/api/v1/admin/search-abuse/ip-blocks', block).expect(200);

    const blocked = await projects().expect(403);
    expect(blocked.body.error).toMatchObject({ code: 'SEARCH_RESTRICTED' });
    expect(blocked.body.error.details ?? {}).not.toHaveProperty('until');
    await projects('203.0.113.78').expect(200);
    const list = await admin.agent.get('/api/v1/admin/search-abuse/blocks').expect(200);
    expect(list.body.data.ipBlocks).toMatchObject([{ ipHash: block.ipHash, reason: block.reason }]);

    clock.set(new Date(clock.now().getTime() + 3 * 3_600_000));
    await projects().expect(200); // ended
    await send(admin, 'post', '/api/v1/admin/search-abuse/ip-blocks', block).expect(200);
    await send(admin, 'delete', `/api/v1/admin/search-abuse/ip-blocks/${block.ipHash}`, {
      reason: 'Was a school network',
    }).expect(204);
    await projects().expect(200);
    const actions = await prisma.auditEvent.findMany({
      where: { action: { startsWith: 'moderation.ip_block.' } },
      select: { action: true },
    });
    expect(actions.map((a) => a.action).sort()).toEqual([
      'moderation.ip_block.lift',
      'moderation.ip_block.set',
      'moderation.ip_block.set',
    ]);
  });
});

describe('account search restrictions', () => {
  it('up to 90 days; the account gets 403 on search; lifting needs a reason; nobody is told', async () => {
    const admin = await client(['member', 'admin']);
    const person = await client();
    const url = `/api/v1/admin/users/${person.user.id}/search-restriction`;
    const until = (days: number) =>
      new Date(clock.now().getTime() + days * 86_400_000).toISOString();
    await send(admin, 'post', url, { until: until(91), reason: 'Mass scraping' }).expect(422);
    await send(admin, 'post', url, { until: until(7), reason: 'Mass scraping' }).expect(204);
    const res = await person.agent
      .get('/api/v1/search/people?q=x')
      .set('X-Forwarded-For', '203.0.113.90')
      .expect(403);
    expect(res.body.error.code).toBe('SEARCH_RESTRICTED');
    expect(await prisma.notification.count({ where: { userId: person.user.id } })).toBe(0);
    await send(admin, 'delete', url, { reason: 'no' }).expect(422);
    await send(admin, 'delete', url, { reason: 'Talked to them' }).expect(204);
    await person.agent
      .get('/api/v1/search/people?q=x')
      .set('X-Forwarded-For', '203.0.113.90')
      .expect(200);
    await send(admin, 'delete', url, { reason: 'Talked to them' }).expect(404);
  });
});
