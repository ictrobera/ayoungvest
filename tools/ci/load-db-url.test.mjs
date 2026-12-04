// The load-test database guard (PP1.14-S08, D-601): load scripts only ever reach a local database
// named ayoungvest_load.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { LOAD_DATABASE, toLoadUrl } from '../../apps/api/scripts/with-load-db.mjs';

describe('toLoadUrl', () => {
  it('renames the database of a local URL, keeping the user and options', () => {
    assert.equal(LOAD_DATABASE, 'ayoungvest_load');
    assert.equal(
      toLoadUrl('postgresql://app_user:pw@localhost:5432/ayoungvest_test?schema=public'),
      'postgresql://app_user:pw@localhost:5432/ayoungvest_load?schema=public',
    );
    assert.equal(
      toLoadUrl('postgresql://u:p@127.0.0.1:5433/x'),
      'postgresql://u:p@127.0.0.1:5433/ayoungvest_load',
    );
  });

  it('refuses any other host, so a hosted database is never touched', () => {
    assert.equal(
      toLoadUrl('postgresql://u:p@aws-0-eu-central-1.pooler.supabase.com:6543/postgres'),
      null,
    );
    assert.equal(toLoadUrl('postgresql://u:p@db.internal:5432/ayoungvest'), null);
    assert.equal(toLoadUrl(undefined), null);
  });
});
