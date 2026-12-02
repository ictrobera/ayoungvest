import { Prisma } from '../../../generated/prisma/client.js';
import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { SettingsRepository } from '../application/settings.service.js';

// platform_settings (PP1.13-S03a): one row per changed key; a key without a row has its default.
// A null value is stored as JSON null.

const json = (value: unknown) =>
  value === null ? Prisma.JsonNull : (value as Prisma.InputJsonValue);

export class PrismaSettingsRepository implements SettingsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  find(key: string, tx?: Tx) {
    const db = tx ? asPrismaTx(tx) : this.prisma;
    return db.platformSetting.findUnique({
      where: { key },
      select: { value: true, updatedAt: true },
    });
  }

  all() {
    return this.prisma.platformSetting.findMany({
      select: { key: true, value: true, updatedAt: true },
    });
  }

  async save(tx: Tx, key: string, value: unknown, updatedBy: string): Promise<Date> {
    const row = await asPrismaTx(tx).platformSetting.upsert({
      where: { key },
      create: { key, value: json(value), updatedBy },
      update: { value: json(value), updatedBy },
      select: { updatedAt: true },
    });
    return row.updatedAt;
  }
}
