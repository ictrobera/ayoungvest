import { afterAll, describe, expect, it } from 'vitest';

import * as smoke from '../../src/shared/infrastructure/db-smoke.pg.js';
import { buildTestApp } from '../helpers/app.js';

// The smoke check's database facts (D-386, D-692), as app_user: the login, audit rows that can be
// neither changed nor deleted, and no right beyond reading and writing rows.
const { container } = buildTestApp();
const { prisma } = container;
afterAll(() => container.lifecycle.shutdown());

describe('[D-386] database smoke facts', () => {
  it('app_user, and audit rows protected', async () => {
    const facts = await smoke.connectionFacts(prisma);
    expect(facts.role).toBe('app_user');
    expect(await smoke.auditRowsProtected(prisma)).toBe(true);
  });

  it('[D-692] app_user owns nothing, may not truncate the tables, and sees no migration history', async () => {
    const rights = await smoke.beyondRows(prisma);
    expect(rights.tables).toBeGreaterThan(50);
    expect(rights.beyond).toEqual([]);
    expect(rights.owned).toEqual([]);
    expect(rights.migrations).toBe(false);
  });
});
