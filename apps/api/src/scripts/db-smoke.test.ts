import { describe, expect, it } from 'vitest';

import { isAppLogin, listed, transportOk } from './db-smoke.js';

describe('isAppLogin (PP1.14-Y6)', () => {
  it('accepts app_user and the cPanel form <account>_app', () => {
    expect(isAppLogin('app_user')).toBe(true);
    expect(isAppLogin('ayoungv1_app')).toBe(true);
    expect(isAppLogin('youngvng_app')).toBe(true);
  });

  it('refuses the owner and other logins', () => {
    for (const role of [
      'ayoungvest',
      'ayoungv1_owner',
      'youngvng_api',
      'root',
      '_app',
      'Ayoung_app',
      'a_app_x',
    ]) {
      expect(isAppLogin(role)).toBe(false);
    }
  });
});

describe('transportOk (D-692)', () => {
  it('accepts an encrypted connection to anywhere', () => {
    expect(transportOk(true, 'postgresql://u:p@db.example.test:5432/x?sslmode=verify-full')).toBe(
      true,
    );
  });

  it("accepts a plain one only to this machine, as on Yegara's localhost", () => {
    expect(transportOk(false, 'postgresql://u:p@localhost:5432/youngvng_ayoungvest')).toBe(true);
    expect(transportOk(false, 'postgresql://u:p@127.0.0.1:5432/x')).toBe(true);
    expect(transportOk(false, 'postgresql://u:p@[::1]:5432/x')).toBe(true);
    expect(transportOk(false, 'postgresql:///x?host=/var/run/postgresql')).toBe(true);
    expect(transportOk(false, 'postgresql://u:p@db.example.test:5432/x')).toBe(false);
    expect(transportOk(false, 'not a url')).toBe(false);
  });
});

describe('listed (D-692)', () => {
  it('lists at most eight items, then how many more', () => {
    const items = Array.from({ length: 9 }, (_, i) => `t${i}`);
    expect(listed(items.slice(0, 2))).toBe('t0, t1');
    expect(listed(items)).toBe('t0, t1, t2, t3, t4, t5, t6, t7 and 1 more');
  });
});
