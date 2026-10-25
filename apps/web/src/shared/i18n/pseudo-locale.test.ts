import { describe, expect, it } from 'vitest';

import { pseudoString, pseudoTree } from './pseudo';

describe('pseudo-locale generator (en-XA)', () => {
  it('keeps {{placeholders}} intact', () => {
    const out = pseudoString('Hello {{name}}, you have {{count}} items');
    expect(out).toContain('{{name}}');
    expect(out).toContain('{{count}}');
    expect(out).not.toContain('Hello');
  });

  it('makes strings longer than 5 characters at least 1.4 times as long', () => {
    for (const text of ['Language', 'coming soon', 'Web app skeleton — shared package loaded']) {
      expect(pseudoString(text).length).toBeGreaterThanOrEqual(Math.ceil(text.length * 1.4));
    }
  });

  it('converts nested namespaces', () => {
    expect(pseudoTree({ a: { b: 'Close' } })).toEqual({ a: { b: pseudoString('Close') } });
  });
});
