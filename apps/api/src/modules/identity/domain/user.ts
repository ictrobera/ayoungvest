// Account rules (PP1.1-S02): email normalization and who may sign in. Persistence comes in S01's
// tables; flows (S04–S08) use these rules.

export type UserStatus = 'active' | 'suspended' | 'banned' | 'pending_deletion' | 'deleted';

export type AccountState = {
  status: UserStatus;
  emailVerifiedAt: Date | null;
  suspendedUntil: Date | null;
};

/** Trim and lowercase. No provider-specific dot or plus folding (two addresses stay two). */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isVerified(user: Pick<AccountState, 'emailVerifiedAt'>): boolean {
  return user.emailVerifiedAt !== null;
}

export type SignInEligibility =
  | { kind: 'ok' }
  | { kind: 'unverified' }
  | { kind: 'suspended'; until: Date | null }
  | { kind: 'banned' }
  | { kind: 'deletion_scheduled' }
  | { kind: 'unavailable' };

/**
 * Whether an account may sign in now (D-c, D-h, A-2, A-3):
 * - pending deletion → `deletion_scheduled` (the purge date and a cancel link, PP1.12-S03b);
 * - deleted → `unavailable` (the caller answers with the generic 401);
 * - banned → `banned`;
 * - suspended → `suspended`, unless the suspension has ended (`suspendedUntil <= now`), which is `ok`;
 * - otherwise not yet verified → `unverified`.
 */
export function signInEligibility(user: AccountState, now: Date): SignInEligibility {
  if (user.status === 'pending_deletion') return { kind: 'deletion_scheduled' };
  if (user.status === 'deleted') return { kind: 'unavailable' };
  if (user.status === 'banned') return { kind: 'banned' };
  if (user.status === 'suspended') {
    const ended = user.suspendedUntil !== null && user.suspendedUntil.getTime() <= now.getTime();
    if (!ended) return { kind: 'suspended', until: user.suspendedUntil };
  }
  return isVerified(user) ? { kind: 'ok' } : { kind: 'unverified' };
}
