import { describe, expect, it } from 'vitest';

import { normalizeRoles } from './admin-users.service.js';

// PP1.2-S02: every account keeps `member`; roles come back deduplicated in a fixed order.
describe('normalizeRoles', () => {
  it.each([
    [[], ['member']],
    [
      ['admin', 'curator', 'admin'],
      ['member', 'curator', 'admin'],
    ],
    [
      ['moderator', 'member'],
      ['member', 'moderator'],
    ],
  ] as const)('%j → %j', (input, expected) => {
    expect(normalizeRoles(input)).toEqual(expected);
  });
});
