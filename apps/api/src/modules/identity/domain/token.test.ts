import { describe, expect, it } from 'vitest';

import {
  generateToken,
  hashToken,
  isExpired,
  tokenExpiresAt,
  tokenState,
  TOKEN_TTL_MS,
} from './token.js';

describe('tokens (PP1.1-S02, ACC-02, ACC-05)', () => {
  it('raw is base64url of 32 bytes; only its SHA-256 hash is meant for storage', () => {
    const { raw, hash } = generateToken();
    expect(raw).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(raw)).toBe(hash);
    expect(generateToken().raw).not.toBe(raw);
  });

  it('verification links last 24 h, reset links 1 h', () => {
    expect(TOKEN_TTL_MS.email_verify).toBe(24 * 3_600_000);
    expect(TOKEN_TTL_MS.password_reset).toBe(3_600_000);
    const issued = new Date('2026-01-01T00:00:00.000Z');
    expect(tokenExpiresAt('email_verify', issued).toISOString()).toBe('2026-01-02T00:00:00.000Z');
    expect(tokenExpiresAt('password_reset', issued).toISOString()).toBe('2026-01-01T01:00:00.000Z');
  });

  it('is still valid at exactly the expiry time and expired 1 ms later (fake clock)', () => {
    const expiresAt = new Date('2026-01-01T01:00:00.000Z');
    expect(isExpired(expiresAt, new Date(expiresAt))).toBe(false);
    expect(isExpired(expiresAt, new Date(expiresAt.getTime() + 1))).toBe(true);
  });

  it('a used token stays "used", even after it would have expired', () => {
    const expiresAt = new Date('2026-01-01T01:00:00.000Z');
    const before = new Date('2026-01-01T00:30:00.000Z');
    const after = new Date('2026-01-01T02:00:00.000Z');
    expect(tokenState({ expiresAt, usedAt: null }, before)).toBe('valid');
    expect(tokenState({ expiresAt, usedAt: null }, after)).toBe('expired');
    expect(tokenState({ expiresAt, usedAt: before }, after)).toBe('used');
  });
});
