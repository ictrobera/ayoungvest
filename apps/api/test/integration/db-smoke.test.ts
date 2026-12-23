import { afterAll, describe, expect, it } from 'vitest';

import * as smoke from '../../src/shared/infrastructure/db-smoke.pg.js';
import { buildTestApp } from '../helpers/app.js';

// The smoke check's database facts (D-386), as app_user: the login, and audit rows that can be
// neither changed nor deleted.
const { container } = buildTestApp();
const { prisma } = container;
afterAll(() => container.lifecycle.shutdown());

describe('[D-386] database smoke facts', () => {
  it('app_user, and audit rows protected without keeping the scratch row', async () => {
    const facts = await smoke.connectionFacts(prisma);
    expect(facts.role).toBe('app_user');
    expect(await smoke.auditRowsProtected(prisma)).toBe(true);
    expect(await prisma.auditEvent.count({ where: { id: 'smoke-check' } })).toBe(0);
  });
});
