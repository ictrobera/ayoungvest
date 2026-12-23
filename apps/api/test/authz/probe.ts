import { randomUUID } from 'node:crypto';

import type { Express } from 'express';
import request from 'supertest';

import type { Container } from '../../src/container.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';

import type { Entry, Role } from './matrix.js';

// One request per route and actor for the authorization inventory (PP1.14-S01, D-594 Q-1).
// Path IDs are random and bodies empty, so an allowed actor gets the handler's own answer
// (400/404/422/200…) and a denied one the guard's: 401 UNAUTHENTICATED, 403 EMAIL_NOT_VERIFIED
// or 403 FORBIDDEN. Probe actors never re-entered their password, so a `recentAuth` route answers
// an allowed actor 403 REAUTH_REQUIRED.

export const ACTORS = ['visitor', 'unverified', 'member', 'curator', 'moderator', 'admin'] as const;
export type ActorName = (typeof ACTORS)[number];

type Session = { cookie: string; csrf: string };
export type Actor = {
  name: ActorName;
  roles: readonly Role[];
  verified: boolean;
  /** A new session for this actor (each `session` route gets its own). */
  newSession: (() => Promise<Session>) | null;
  session: Session | null;
};

export async function createActors(app: Express, container: Container): Promise<Actor[]> {
  const make = async (name: ActorName, roles: Role[], verified: boolean): Promise<Actor> => {
    const user = await createVerifiedUser(container, {
      email: `authz-${name}@example.com`,
      verified,
      roles: ['member', ...roles],
    });
    const newSession = async () => {
      const { cookie, csrf } = await signInAs(app, container, user);
      return { cookie, csrf };
    };
    return { name, roles, verified, newSession, session: await newSession() };
  };
  return [
    { name: 'visitor', roles: [], verified: false, newSession: null, session: null },
    await make('unverified', [], false),
    await make('member', [], true),
    await make('curator', ['curator'], true),
    await make('moderator', ['moderator'], true),
    await make('admin', ['admin'], true),
  ];
}

/** Fills `:params` with random values: UUIDs for IDs, short strings for the rest. */
export function fillPath(path: string): string {
  return path.replace(/:(\w+)/g, (_m, name: string) =>
    /id$/i.test(name) || name === 'rid' || name === 'oid' || name === 'iid'
      ? randomUUID()
      : `authz${randomUUID().slice(0, 8)}`,
  );
}

export type Expected =
  { allowed: false; status: 401 | 403; code: string } | { allowed: true; reauth: boolean };

export function expectedFor(entry: Entry, actor: Actor): Expected {
  const { access, flags } = entry;
  const reauth = flags.includes('recentAuth');
  if (flags.includes('signedLink')) return { allowed: false, status: 403, code: 'FORBIDDEN' };
  if (access === 'public') return { allowed: true, reauth: false };
  if (!actor.session) return { allowed: false, status: 401, code: 'UNAUTHENTICATED' };
  if (access === 'member') return { allowed: true, reauth };
  if (access === 'verified') {
    return actor.verified
      ? { allowed: true, reauth }
      : { allowed: false, status: 403, code: 'EMAIL_NOT_VERIFIED' };
  }
  return access.some((role) => actor.roles.includes(role))
    ? { allowed: true, reauth }
    : { allowed: false, status: 403, code: 'FORBIDDEN' };
}

export type Answer = { status: number; code: string | undefined };

export async function probe(
  app: Express,
  method: string,
  path: string,
  session: Session | null,
): Promise<Answer> {
  const url = `/api/v1${fillPath(path)}`;
  const verb = method.toLowerCase() as 'get' | 'post' | 'put' | 'patch' | 'delete';
  let req = request(app)[verb](url);
  if (session) {
    req = req.set('Cookie', session.cookie);
    if (verb !== 'get') req = req.set('X-CSRF-Token', session.csrf);
  }
  const res = verb === 'get' ? await req : await req.send({});
  const body = res.body as { error?: { code?: string } } | undefined;
  return { status: res.status, code: body?.error?.code };
}

/** Why an answer doesn't match what the matrix expects; null when it matches. */
export function mismatch(expected: Expected, answer: Answer): string | null {
  const got = `${answer.status} ${answer.code ?? ''}`.trim();
  if (answer.status >= 500) return `server error: ${got}`;
  if (!expected.allowed) {
    return answer.status === expected.status && answer.code === expected.code
      ? null
      : `expected ${expected.status} ${expected.code}, got ${got}`;
  }
  if (answer.code === 'REAUTH_REQUIRED') {
    return expected.reauth ? null : `got REAUTH_REQUIRED, but the line has no recentAuth`;
  }
  if (expected.reauth) return `expected 403 REAUTH_REQUIRED, got ${got}`;
  if (answer.status === 401 || answer.status === 403)
    return `expected to pass the gate, got ${got}`;
  return null;
}
