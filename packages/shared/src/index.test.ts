import { describe, expect, it } from 'vitest';

import { limits } from './index.js';

describe('@ayoungvest/shared', () => {
  it('exports a frozen limits object', () => {
    expect(limits).toBeTypeOf('object');
    expect(Object.isFrozen(limits)).toBe(true);
  });
});
