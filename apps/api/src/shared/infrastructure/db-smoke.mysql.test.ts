import { describe, expect, it } from 'vitest';

import { isLocalClient } from './db-smoke.mysql.js';

// PP1.14-Y3 (D-653, D-656): the MySQL smoke check accepts only a connection from this machine.
describe('isLocalClient', () => {
  it('localhost and loopback addresses only', () => {
    for (const user of ['app_user@localhost', 'app_user@127.0.0.1', 'app_user@::1']) {
      expect(isLocalClient(user)).toBe(true);
    }
    for (const user of ['app_user@172.22.0.1', 'app_user@db.example.com', '']) {
      expect(isLocalClient(user)).toBe(false);
    }
  });
});
