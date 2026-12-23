import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { text } from 'node:stream/consumers';

import { describe, expect, it } from 'vitest';

import { backupTime, restore, withoutTriggers } from '../scripts/backup-restore.mjs';

// The restore of our own backup (PP1.14-Y7, D-674; PostgreSQL: Y9, D-681); the whole restore runs
// in the drill (tools/release/restore-drill.mjs) on PostgreSQL 13 and on MySQL.
const DUMP = [
  'CREATE TABLE `audit_events` (`id` char(36) NOT NULL);',
  "INSERT INTO `audit_events` VALUES ('a');",
  '/*!50003 SET @saved_sql_mode = @@sql_mode */ ;',
  'DELIMITER ;;',
  "/*!50003 CREATE*/ /*!50017 DEFINER=`ac_owner`@`%`*/ /*!50003 TRIGGER `audit_events_no_update` BEFORE UPDATE ON `audit_events` FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_events is append-only' */;;",
  'DELIMITER ;',
  '/*!50003 SET sql_mode = @saved_sql_mode */ ;',
  'DELIMITER ;;',
  '/*!50001 a block without one */;;',
  'DELIMITER ;',
  '-- Dump completed on 2026-12-14 03:15:43',
  '',
].join('\n');

const filtered = (chunks: string[]) => text(Readable.from(chunks).pipe(withoutTriggers()));

describe('withoutTriggers', () => {
  it("drops mysqldump's trigger blocks and keeps everything else", async () => {
    const out = await filtered([DUMP]);
    expect(out).not.toContain('TRIGGER');
    expect(out).toContain("INSERT INTO `audit_events` VALUES ('a');");
    expect(out).toContain('/*!50001 a block without one */;;');
    expect(out).toContain('-- Dump completed');
    expect(out).toBe(DUMP.replace(/DELIMITER ;;\n\/\*!50003 CREATE[^\n]*\nDELIMITER ;\n/, ''));
  });

  it('gives the same result however the dump is cut into chunks', async () => {
    const whole = await filtered([DUMP]);
    for (const size of [1, 7, 50]) {
      const chunks = Array.from({ length: Math.ceil(DUMP.length / size) }, (_, i) =>
        DUMP.slice(i * size, (i + 1) * size),
      );
      expect(await filtered(chunks)).toBe(whole);
    }
  });
});

describe('restore', () => {
  it("reads the backup's time from its name", () => {
    expect(backupTime('/x/ayoungvest-2026-12-14T0315Z.db.sql.gz')?.toISOString()).toBe(
      '2026-12-14T03:15:00.000Z',
    );
    expect(backupTime('dump.sql.gz')).toBeNull();
  });

  it('needs the opened files and a PostgreSQL or MySQL owner URL', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'av-restore-test-'));
    const dump = join(dir, 'ayoungvest-2026-12-14T0315Z.db.sql.gz');
    writeFileSync(dump, '');
    const env = { MIGRATION_DATABASE_URL: 'mysql://o:p@localhost:3306/db' };
    await expect(restore([], env)).rejects.toThrow('<name>.db.sql.gz');
    await expect(restore([`${dump}.avb`], env)).rejects.toThrow('<name>.db.sql.gz');
    await expect(restore([dump, '--files', join(dir, 'x.zip')], env)).rejects.toThrow('--files');
    await expect(restore([dump], { MIGRATION_DATABASE_URL: 'sqlite:///tmp/db' })).rejects.toThrow(
      'postgresql:// or mysql://',
    );
  });
});
