import { afterAll, describe, expect, it } from 'vitest';

import * as mysqlSmoke from '../../src/shared/infrastructure/db-smoke.mysql.js';
import * as pgSmoke from '../../src/shared/infrastructure/db-smoke.pg.js';
import { buildTestApp } from '../helpers/app.js';
import { isMysql } from '../helpers/db.js';

// The smoke check's database facts (D-386; MySQL in PP1.14-Y3, D-656), as app_user: the login,
// and audit rows that can be neither changed nor deleted. (Docker's port forwarding makes MySQL
// see a network address, so "local" is checked in db-smoke.mysql.test.ts.)
const { container } = buildTestApp();
const { prisma } = container;
const smoke = isMysql() ? mysqlSmoke : pgSmoke;
afterAll(() => container.lifecycle.shutdown());

describe('[D-386] database smoke facts', () => {
  it('app_user, and audit rows protected without keeping the scratch row', async () => {
    const facts = await smoke.connectionFacts(prisma);
    expect(facts.role).toBe('app_user');
    expect(await smoke.auditRowsProtected(prisma)).toBe(true);
    expect(await prisma.auditEvent.count({ where: { id: 'smoke-check' } })).toBe(0);
  });
});
