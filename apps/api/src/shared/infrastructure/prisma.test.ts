import { describe, expect, it } from 'vitest';

import { mysqlPoolConfig } from './prisma.js';

describe('mysqlPoolConfig (D-653, D-670)', () => {
  const url = 'mysql://app:secret@localhost:3306/ayoungvest';

  it("takes the URL's connection_limit, else the driver's default", () => {
    expect(mysqlPoolConfig(`${url}?connection_limit=4`).connectionLimit).toBe(4);
    expect(mysqlPoolConfig(url).connectionLimit).toBeUndefined();
  });

  it('puts DATABASE_POOL_SIZE before the URL', () => {
    expect(mysqlPoolConfig(`${url}?connection_limit=10`, 3).connectionLimit).toBe(3);
  });
});
