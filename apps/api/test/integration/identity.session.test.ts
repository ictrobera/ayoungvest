import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { captureLogs } from '../helpers/log-capture.js';

// PP1.1-S03: sessions, GET /auth/session, POST /auth/sign-out, CSRF, cookie flags, log redaction.
const logs = captureLogs();
const { app, container, clock } = buildTestApp({ logger: logs.logger });
const { prisma } = container;
const t0 = new Date('2026-01-01T00:00:00.000Z');
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const COOKIE = container.config.SESSION_COOKIE_NAME;

const setCookie = (res: request.Response): string => {
  const header = res.headers['set-cookie'] as unknown as string[] | undefined;
  return header?.find((c) => c.startsWith(`${COOKIE}=`)) ?? '';
};

beforeEach(async () => {
  await truncateAll(prisma);
  clock.set(t0);
  logs.lines.length = 0;
});
afterAll(() => prisma.$disconnect());

describe('GET /auth/session (PP1.1-S03)', () => {
  it('visitor → no user and no CSRF token, never cached', async () => {
    const res = await asVisitor(app).get('/api/v1/auth/session').expect(200);
    expect(res.body).toEqual({ data: { user: null, csrfToken: null } });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('signed in → the session user and the CSRF token', async () => {
    const user = await createVerifiedUser(container, { displayName: 'Abebe', roles: ['member'] });
    const { agent, csrf } = await signInAs(app, container, user);
    const res = await agent.get('/api/v1/auth/session').expect(200);
    expect(res.body.data).toEqual({
      user: {
        id: user.id,
        email: user.email,
        displayName: 'Abebe',
        emailVerified: true,
        roles: ['member'],
        status: 'active',
        locale: 'en',
        calendar: 'gregorian',
        theme: 'system',
        onboardingCompleted: false,
      },
      csrfToken: csrf,
    });
  });

  it('a cookie matching no session → visitor, and the cookie is cleared', async () => {
    const res = await request(app)
      .get('/api/v1/auth/session')
      .set('Cookie', `${COOKIE}=${'x'.repeat(43)}`)
      .expect(200);
    expect(res.body.data.user).toBeNull();
    expect(setCookie(res)).toMatch(/Expires=Thu, 01 Jan 1970/);
  });

  it('stores a salted hash of the IP, never the IP, and the user agent', async () => {
    const user = await createVerifiedUser(container);
    const { sessionId } = await signInAs(app, container, user, {
      ip: '196.188.10.20',
      userAgent: 'Mozilla/5.0 test',
    });
    const row = await prisma.session.findUniqueOrThrow({ where: { id: sessionId } });
    expect(row.ipHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.ipHash).not.toContain('196.188');
    expect(row.userAgent).toBe('Mozilla/5.0 test');
  });
});

describe('session lifetime (PP1.1-S03, SEC-03)', () => {
  it('a slid session re-sends the cookie with HttpOnly, Secure, SameSite=Lax, Path=/ and 30 days', async () => {
    const user = await createVerifiedUser(container);
    const { agent } = await signInAs(app, container, user);
    clock.advance(2 * DAY);
    const res = await agent.get('/api/v1/auth/session').expect(200);
    const cookie = setCookie(res);
    for (const flag of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/', 'Max-Age=2592000']) {
      expect(cookie).toContain(flag);
    }
  });

  it('slides at most once a day: 1 hour later nothing is written, 2 days later the expiry moves', async () => {
    const user = await createVerifiedUser(container);
    const { agent, sessionId } = await signInAs(app, container, user);
    const before = await prisma.session.findUniqueOrThrow({ where: { id: sessionId } });
    clock.advance(HOUR);
    const quiet = await agent.get('/api/v1/auth/session').expect(200);
    expect(setCookie(quiet)).toBe('');
    const unchanged = await prisma.session.findUniqueOrThrow({ where: { id: sessionId } });
    expect(unchanged.updatedAt).toEqual(before.updatedAt);
    clock.advance(2 * DAY);
    await agent.get('/api/v1/auth/session').expect(200);
    const slid = await prisma.session.findUniqueOrThrow({ where: { id: sessionId } });
    expect(slid.expiresAt.getTime()).toBe(t0.getTime() + HOUR + 2 * DAY + 30 * DAY);
  });

  it('[SEC-03] valid at 29 d 23 h idle; at 30 d + 1 s idle it is rejected and deleted', async () => {
    const user = await createVerifiedUser(container);
    const first = await signInAs(app, container, user);
    clock.advance(29 * DAY + 23 * HOUR);
    const alive = await first.agent.get('/api/v1/auth/session').expect(200);
    expect(alive.body.data.user?.id).toBe(user.id);

    clock.set(t0);
    const second = await signInAs(app, container, user);
    clock.advance(30 * DAY + 1000);
    const gone = await second.agent.get('/api/v1/auth/session').expect(200);
    expect(gone.body.data.user).toBeNull();
    expect(await prisma.session.findUnique({ where: { id: second.sessionId } })).toBeNull();
  });

  it('a banned account loses its session; a suspended one keeps it (P1.11 decides suspension)', async () => {
    const banned = await createVerifiedUser(container, { status: 'banned' });
    const b = await signInAs(app, container, banned);
    const res = await b.agent.get('/api/v1/auth/session').expect(200);
    expect(res.body.data.user).toBeNull();
    expect(setCookie(res)).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect(await prisma.session.count({ where: { userId: banned.id } })).toBe(0);

    const suspended = await createVerifiedUser(container, { status: 'suspended' });
    const s = await signInAs(app, container, suspended);
    const ok = await s.agent.get('/api/v1/auth/session').expect(200);
    expect(ok.body.data.user.status).toBe('suspended');
  });
});

describe('POST /auth/sign-out (PP1.1-S03)', () => {
  it('without X-CSRF-Token → 403 CSRF_INVALID, and the session stays', async () => {
    const user = await createVerifiedUser(container);
    const { agent, sessionId } = await signInAs(app, container, user);
    const res = await agent.post('/api/v1/auth/sign-out').expect(403);
    expect(res.body.error.code).toBe('CSRF_INVALID');
    expect(await prisma.session.count({ where: { id: sessionId } })).toBe(1);
  });

  it('with the token → 204, the session is deleted and the cookie cleared; repeating → 204', async () => {
    const user = await createVerifiedUser(container);
    const { agent, csrf, sessionId } = await signInAs(app, container, user);
    const res = await agent.post('/api/v1/auth/sign-out').set('X-CSRF-Token', csrf).expect(204);
    expect(setCookie(res)).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect(await prisma.session.count({ where: { id: sessionId } })).toBe(0);
    await agent.post('/api/v1/auth/sign-out').set('X-CSRF-Token', csrf).expect(204);
  });

  it('[SEC-01] visitor → 204 (nothing to end); another user’s CSRF token → 403', async () => {
    await asVisitor(app).post('/api/v1/auth/sign-out').expect(204);
    const a = await signInAs(app, container, await createVerifiedUser(container));
    const b = await signInAs(app, container, await createVerifiedUser(container));
    await a.agent.post('/api/v1/auth/sign-out').set('X-CSRF-Token', b.csrf).expect(403);
    expect(await prisma.session.count()).toBe(2);
  });

  it('a foreign Origin → 403 even with the right token', async () => {
    const { agent, csrf } = await signInAs(app, container, await createVerifiedUser(container));
    await agent
      .post('/api/v1/auth/sign-out')
      .set('Origin', 'https://evil.example')
      .set('X-CSRF-Token', csrf)
      .expect(403);
    await agent
      .post('/api/v1/auth/sign-out')
      .set('Origin', container.config.APP_ORIGIN)
      .set('X-CSRF-Token', csrf)
      .expect(204);
  });
});

describe('req.actor and logs (PP1.1-S03)', () => {
  it('other modules see req.actor (the health request is logged with the user ID)', async () => {
    const user = await createVerifiedUser(container);
    const { agent } = await signInAs(app, container, user);
    await agent.get('/api/v1/health/live').expect(200);
    const line = logs.lines
      .map((l) => JSON.parse(l) as Record<string, unknown>)
      .find((l) => {
        const req = l.req as { url?: string } | undefined;
        return req?.url === '/api/v1/health/live';
      });
    expect(line?.userId).toBe(user.id);
  });

  it('no log line contains the session cookie value or the CSRF token', async () => {
    const user = await createVerifiedUser(container);
    const { agent, csrf, cookieValue } = await signInAs(app, container, user);
    clock.advance(2 * DAY); // the response sets the cookie again
    await agent.get('/api/v1/auth/session').expect(200);
    await agent.post('/api/v1/auth/sign-out').expect(403);
    await agent.post('/api/v1/auth/sign-out').set('X-CSRF-Token', csrf).expect(204);
    expect(logs.lines.length).toBeGreaterThanOrEqual(3);
    expect(logs.text()).not.toContain(cookieValue);
    expect(logs.text()).not.toContain(csrf);
  });
});
