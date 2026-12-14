import { describe, expect, it } from 'vitest';

import { isAppLogin } from './db-smoke.js';

describe('isAppLogin (PP1.14-Y6)', () => {
  it('accepts app_user and the cPanel form <account>_app', () => {
    expect(isAppLogin('app_user')).toBe(true);
    expect(isAppLogin('ayoungv1_app')).toBe(true);
  });

  it('refuses the owner and other logins', () => {
    for (const role of ['ayoungvest', 'ayoungv1_owner', 'root', '_app', 'Ayoung_app', 'a_app_x']) {
      expect(isAppLogin(role)).toBe(false);
    }
  });
});
