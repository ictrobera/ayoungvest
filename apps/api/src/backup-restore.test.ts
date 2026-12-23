import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { backupTime, restore } from '../scripts/backup-restore.mjs';

// The restore of our own backup (PP1.14-Y7, D-674; PostgreSQL: Y9, D-681); the whole restore runs
// in the drill (tools/release/restore-drill.mjs) on PostgreSQL 13.

describe('restore', () => {
  it("reads the backup's time from its name", () => {
    expect(backupTime('/x/ayoungvest-2026-12-14T0315Z.db.sql.gz')?.toISOString()).toBe(
      '2026-12-14T03:15:00.000Z',
    );
    expect(backupTime('dump.sql.gz')).toBeNull();
  });

  it('needs the opened files and a PostgreSQL owner URL', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'av-restore-test-'));
    const dump = join(dir, 'ayoungvest-2026-12-14T0315Z.db.sql.gz');
    writeFileSync(dump, '');
    const env = { MIGRATION_DATABASE_URL: 'postgresql://o:p@localhost:5432/db' };
    await expect(restore([], env)).rejects.toThrow('<name>.db.sql.gz');
    await expect(restore([`${dump}.avb`], env)).rejects.toThrow('<name>.db.sql.gz');
    await expect(restore([dump, '--files', join(dir, 'x.zip')], env)).rejects.toThrow('--files');
    for (const url of ['sqlite:///tmp/db', 'mysql://o:p@localhost:3306/db']) {
      await expect(restore([dump], { MIGRATION_DATABASE_URL: url })).rejects.toThrow(
        'MIGRATION_DATABASE_URL must be a postgresql:// URL',
      );
    }
  });
});
