import { describe, expect, it } from 'vitest';

import { legalCurrentQuerySchema, legalDocumentSchema } from './legal.js';

describe('legal schemas (PP1.1-S01)', () => {
  it('locale defaults to en and accepts xx or xx-YY only', () => {
    expect(legalCurrentQuerySchema.parse({})).toEqual({ locale: 'en' });
    expect(legalCurrentQuerySchema.parse({ locale: 'am' })).toEqual({ locale: 'am' });
    expect(legalCurrentQuerySchema.safeParse({ locale: 'english' }).success).toBe(false);
  });

  it('a document summary has a known type, a version and a URL', () => {
    expect(
      legalDocumentSchema.safeParse({ type: 'terms', version: '0', url: '/legal/terms' }).success,
    ).toBe(true);
    expect(
      legalDocumentSchema.safeParse({ type: 'cookies', version: '0', url: '/x' }).success,
    ).toBe(false);
  });
});
