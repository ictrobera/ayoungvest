// Who is making a request (plan §1.4 authorization model). P1.1 resolves it from the session and
// attaches it as req.actor; until then every request is anonymous.

/** Plan P1.1 `users.status`, plus `anonymous` for requests without a session. */
export type ActorStatus =
  'anonymous' | 'active' | 'suspended' | 'banned' | 'pending_deletion' | 'deleted';

export type Actor = {
  readonly userId: string | null;
  readonly roles: readonly string[];
  readonly emailVerified: boolean;
  readonly status: ActorStatus;
};

export const anonymousActor: Actor = Object.freeze({
  userId: null,
  roles: Object.freeze([]) as readonly string[],
  emailVerified: false,
  status: 'anonymous',
});
