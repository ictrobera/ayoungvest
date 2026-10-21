import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { limits } from '../constants/limits.js';
import { ErrorCode } from '../errors/codes.js';

import { cursorQuerySchema, dataEnvelope, errorEnvelopeSchema, listEnvelope } from './common.js';

describe('cursorQuerySchema', () => {
  it('defaults limit to 20 and accepts up to 50', () => {
    expect(cursorQuerySchema.parse({})).toEqual({ limit: 20 });
    expect(cursorQuerySchema.parse({ limit: '50', cursor: 'abc' })).toEqual({
      limit: 50,
      cursor: 'abc',
    });
  });

  it('rejects 0, 51, non-integers and cursors over 200 characters', () => {
    for (const limit of ['0', '51', '2.5', 'x']) {
      expect(cursorQuerySchema.safeParse({ limit }).success).toBe(false);
    }
    expect(cursorQuerySchema.safeParse({ cursor: 'c'.repeat(201) }).success).toBe(false);
  });
});

describe('envelopes', () => {
  it('parses an error envelope', () => {
    const sample = {
      error: { code: 'NOT_FOUND', message: 'errors:NOT_FOUND', requestId: 'abc-123' },
    };
    expect(errorEnvelopeSchema.parse(sample)).toEqual(sample);
    expect(errorEnvelopeSchema.safeParse({ error: { code: 'X', message: 'm' } }).success).toBe(
      false,
    );
  });

  it('builds data and list envelopes', () => {
    const item = z.object({ id: z.string() });
    expect(dataEnvelope(item).parse({ data: { id: 'a' } })).toEqual({ data: { id: 'a' } });
    expect(listEnvelope(item).parse({ data: [{ id: 'a' }], nextCursor: null })).toEqual({
      data: [{ id: 'a' }],
      nextCursor: null,
    });
  });
});

describe('ErrorCode and limits', () => {
  it('lists the plan §2.1 codes', () => {
    expect(ErrorCode.ROUTE_NOT_FOUND).toBe('ROUTE_NOT_FOUND');
    expect(Object.keys(ErrorCode)).toEqual(
      expect.arrayContaining([
        'VALIDATION_FAILED',
        'INVALID_JSON',
        'PAYLOAD_TOO_LARGE',
        'INTERNAL_ERROR',
      ]),
    );
  });

  it('exposes deep-frozen limits', () => {
    expect(limits.pagination).toEqual({ defaultLimit: 20, maxLimit: 50 });
    expect(limits.http.jsonBodyLimitBytes).toBe(102_400);
    expect(Object.isFrozen(limits)).toBe(true);
    expect(Object.isFrozen(limits.pagination)).toBe(true);
    expect(Object.isFrozen(limits.http)).toBe(true);
  });
});
