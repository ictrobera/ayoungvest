import { describe, expect, it } from 'vitest';

import { normalizeSearchText } from './normalize.js';

describe('normalizeSearchText (PP1.9-S01, SRS §7.2)', () => {
  it('folds case and full-width forms, and collapses spaces', () => {
    expect(normalizeSearchText('  ＵＸ／UI   Design ')).toBe('ux ui design');
    expect(normalizeSearchText('AgriTech\tADDIS')).toBe('agritech addis');
  });

  it('drops punctuation at word edges but keeps it inside words', () => {
    expect(normalizeSearchText('Co-founder, (Node.js)!')).toBe('co-founder node.js');
    expect(normalizeSearchText('C++ & Go')).toBe('c go');
  });

  it('keeps Ethiopic letters and drops Ethiopic punctuation', () => {
    expect(normalizeSearchText('ሀና ተስፋዬ።')).toBe('ሀና ተስፋዬ');
    expect(normalizeSearchText('ግብርና፣ ቴክኖሎጂ')).toBe('ግብርና ቴክኖሎጂ');
  });

  it('gives the same key for composed and decomposed forms', () => {
    expect(normalizeSearchText('Café')).toBe(normalizeSearchText('Café'));
  });
});
