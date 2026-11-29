import { createHash, randomBytes } from 'node:crypto';

// Single-use tokens (PP1.1-S02, ACC-02, ACC-05): 32 random bytes sent as base64url; only the
// SHA-256 hash is stored, so a database leak reveals no usable link.

export type TokenPurpose = 'email_verify' | 'password_reset' | 'account_delete';

const HOUR_MS = 60 * 60 * 1000;

/**
 * How long each kind of link stays valid: 24 h to verify an email or confirm an account deletion
 * (PP1.12-S03a), 1 h to reset a password.
 */
export const TOKEN_TTL_MS: Readonly<Record<TokenPurpose, number>> = Object.freeze({
  email_verify: 24 * HOUR_MS,
  password_reset: HOUR_MS,
  account_delete: 24 * HOUR_MS,
});

/** Hex SHA-256 of a raw token, as stored in `auth_tokens.token_hash`. */
export function hashToken(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

/** A new token: `raw` goes into the email link only; `hash` is what gets stored. */
export function generateToken(): { raw: string; hash: string } {
  const raw = randomBytes(32).toString('base64url');
  return { raw, hash: hashToken(raw) };
}

/** The expiry time for a token of `purpose` issued at `issuedAt`. */
export function tokenExpiresAt(purpose: TokenPurpose, issuedAt: Date): Date {
  return new Date(issuedAt.getTime() + TOKEN_TTL_MS[purpose]);
}

/** Expired only once `now` is past `expiresAt`; at exactly `expiresAt` it is still valid. */
export function isExpired(expiresAt: Date, now: Date): boolean {
  return now.getTime() > expiresAt.getTime();
}

export type TokenState = 'valid' | 'expired' | 'used';

/** A stored token's state; a used token stays "used" even after it would have expired. */
export function tokenState(token: { expiresAt: Date; usedAt: Date | null }, now: Date): TokenState {
  if (token.usedAt) return 'used';
  return isExpired(token.expiresAt, now) ? 'expired' : 'valid';
}
