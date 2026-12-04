import { randomUUID } from 'node:crypto';

import { Redis } from 'ioredis';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { loadConfig } from '../../src/config/env.js';
import {
  defaultRateLimitPolicies,
  type PolicyName,
} from '../../src/shared/http/rate-limit-policies.js';
import { fillPath } from '../authz/probe.js';
import { listApiRoutes } from '../authz/routes.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { clearRateLimitKeys } from '../helpers/rate-limit.js';

// [SEC-05] Every rate-limit policy is attached where it should be (PP1.14-S01, D-594 Q-3). Limit
// handlers carry their policy names, so (1) each route's policies are compared with the table
// below without requests, (2) every policy is attached somewhere, and (3) with every limit set to 1
// the second request on one route per policy answers 429.

/** The routes with a rate limit, and their policies. A route not listed here has none. */
const EXPECTED: Readonly<Record<string, readonly PolicyName[]>> = {
  'POST /auth/sign-up': ['signUp'],
  'POST /auth/verification/resend': ['resendVerification'],
  'POST /auth/sign-in': ['signIn'],
  'POST /auth/password/forgot': ['passwordForgot'],
  'POST /auth/password/reset': ['passwordReset'],
  'POST /admin/system/test-error': ['errorTest'],
  'POST /connections/requests': ['connectionRequest'],
  'GET /users/:userId/connections': ['connectionsList'],
  'GET /users/:userId/mutual-connections': ['connectionsList'],
  'GET /me/following': ['connectionsList'],
  'GET /me/followers': ['connectionsList'],
  'POST /me/avatar': ['upload'],
  'POST /projects/:id/media': ['upload'],
  'POST /projects/:id/invitations/by-email': ['emailInvite'],
  'GET /users/mention-search': ['mentionSearch'],
  'GET /likes/:targetType/:targetId/users': ['likersList'],
  'POST /comments': ['comment'],
  'POST /projects/:id/updates': ['post'],
  'POST /posts/media': ['upload'],
  'POST /posts': ['post'],
  'GET /search/people': ['searchMember', 'searchNewAccount', 'searchVisitor'],
  'GET /search/projects': ['searchMember', 'searchNewAccount', 'searchVisitor'],
  'GET /opportunities': ['searchMember', 'searchNewAccount', 'searchVisitor'],
  'POST /reports': ['report'],
  'GET /appeals/context': ['appeal'],
  'POST /appeals': ['appeal'],
  'POST /account/delete-confirm': ['deletionLink'],
  'POST /account/delete-cancel': ['deletionLink'],
  'POST /me/data-requests': ['dataRequest'],
  'POST /csp-reports': ['cspReport'],
  'GET /health': ['health'],
};

/** Policies with no route yet: enforced when their features arrive (R2 messages, R3 AI). */
const NOT_YET_ATTACHED: readonly PolicyName[] = ['message', 'ai'];

/** A well-formed link token that matches no link. */
const TOKEN = 'a'.repeat(43);

type Who = 'visitor' | 'member' | 'newMember' | 'admin';
/** One route per policy for the 429 check, as whom, with a body that passes validation. */
const TRIP: Readonly<
  Record<Exclude<PolicyName, 'message' | 'ai'>, { route: string; who: Who; body?: object }>
> = {
  signUp: { route: 'POST /auth/sign-up', who: 'visitor' },
  resendVerification: {
    route: 'POST /auth/verification/resend',
    who: 'visitor',
    body: { email: 'authz-limit@example.com' },
  },
  signIn: {
    route: 'POST /auth/sign-in',
    who: 'visitor',
    body: { email: 'authz-limit@example.com', password: 'not the password' },
  },
  passwordForgot: {
    route: 'POST /auth/password/forgot',
    who: 'visitor',
    body: { email: 'authz-limit@example.com' },
  },
  passwordReset: {
    route: 'POST /auth/password/reset',
    who: 'visitor',
    body: { token: TOKEN, newPassword: 'a long enough password' },
  },
  errorTest: { route: 'POST /admin/system/test-error', who: 'admin' },
  connectionRequest: { route: 'POST /connections/requests', who: 'member' },
  connectionsList: { route: 'GET /me/following', who: 'member' },
  upload: { route: 'POST /posts/media', who: 'member' },
  emailInvite: { route: 'POST /projects/:id/invitations/by-email', who: 'member' },
  mentionSearch: { route: 'GET /users/mention-search', who: 'member' },
  likersList: { route: 'GET /likes/:targetType/:targetId/users', who: 'member' },
  comment: { route: 'POST /comments', who: 'member' },
  post: { route: 'POST /posts', who: 'member' },
  searchVisitor: { route: 'GET /search/projects', who: 'visitor' },
  searchNewAccount: { route: 'GET /search/projects', who: 'newMember' },
  searchMember: { route: 'GET /search/projects', who: 'member' },
  report: { route: 'POST /reports', who: 'member' },
  appeal: { route: 'GET /appeals/context', who: 'visitor' },
  deletionLink: { route: 'POST /account/delete-cancel', who: 'visitor', body: { token: TOKEN } },
  dataRequest: { route: 'POST /me/data-requests', who: 'member' },
  health: { route: 'GET /health', who: 'visitor' },
  cspReport: { route: 'POST /csp-reports', who: 'visitor' },
};

const config = loadConfig();
const redis = new Redis(config.REDIS_URL);

const one = Object.fromEntries(
  Object.entries(defaultRateLimitPolicies).map(([name, rules]) => [
    name,
    rules.map((rule) => ({ ...rule, max: 1 })),
  ]),
);
const { app, container, clock } = buildTestApp({
  queuePrefix: `av:test:${randomUUID()}`,
  config: { RATE_LIMIT_OVERRIDES: one },
});
const routes = listApiRoutes(app);
type Session = { cookie: string; csrf: string } | null;
const sessions: Record<Who, Session> = {
  visitor: null,
  member: null,
  newMember: null,
  admin: null,
};

beforeAll(async () => {
  await clearRateLimitKeys(redis);
  await truncateAll(container.prisma);
  const old = new Date(clock.now().getTime() - 365 * 86_400_000);
  const make = async (roles: ('member' | 'admin')[], createdAt?: Date) => {
    const user = await createVerifiedUser(container, { roles });
    if (createdAt)
      await container.prisma.user.update({ where: { id: user.id }, data: { createdAt } });
    const { cookie, csrf } = await signInAs(app, container, user);
    return { cookie, csrf };
  };
  sessions.member = await make(['member'], old);
  sessions.newMember = await make(['member']);
  sessions.admin = await make(['member', 'admin'], old);
});

afterAll(async () => {
  await clearRateLimitKeys(redis);
  await truncateAll(container.prisma);
  await container.lifecycle.shutdown();
  redis.disconnect();
});

describe('[SEC-05] rate-limit attachment', () => {
  it('each route has exactly the policies in the table', () => {
    const actual = Object.fromEntries(
      routes.filter((r) => r.policies.length > 0).map((r) => [r.key, r.policies]),
    );
    const expected = Object.fromEntries(
      Object.entries(EXPECTED).map(([key, policies]) => [key, [...policies].sort()]),
    );
    expect(actual).toEqual(expected);
  });

  it('every policy is attached to a route, except those whose feature has not arrived', () => {
    const attached = new Set(routes.flatMap((r) => r.policies));
    const unattached = (Object.keys(defaultRateLimitPolicies) as PolicyName[]).filter(
      (name) => !attached.has(name),
    );
    expect(unattached.sort()).toEqual([...NOT_YET_ATTACHED].sort());
  });

  it('answers 429 on the second request with each policy set to 1', async () => {
    const problems: string[] = [];
    for (const [policy, trip] of Object.entries(TRIP)) {
      await clearRateLimitKeys(redis);
      const [method, path] = trip.route.split(' ') as [string, string];
      const url = `/api/v1${fillPath(path)}`;
      const session = sessions[trip.who];
      const send = async () => {
        const verb = method.toLowerCase() as 'get' | 'post';
        let req = request(app)[verb](url).set('X-Forwarded-For', '198.51.100.77');
        if (session) req = req.set('Cookie', session.cookie).set('X-CSRF-Token', session.csrf);
        const res = verb === 'get' ? await req : await req.send(trip.body ?? {});
        return {
          status: res.status,
          code: (res.body as { error?: { code?: string } }).error?.code,
        };
      };
      const first = await send();
      const second = await send();
      // The 429 came from this policy: its counter exists (the search tiers share one handler).
      const counted = (await redis.keys(`rl:${policy}:*`)).length > 0;
      if (first.status === 429 || second.status !== 429 || !counted) {
        problems.push(
          `${policy} on ${trip.route}: ${first.status} ${first.code ?? ''} then ${second.status} ${second.code ?? ''}${counted ? '' : ', no counter'}`,
        );
      }
    }
    expect(problems).toEqual([]);
  });
});
