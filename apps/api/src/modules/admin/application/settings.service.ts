import type { AdminSetting, SettingKey, SettingValues } from '@ayoungvest/shared';
import { SETTING_KEYS } from '@ayoungvest/shared';

import type { Actor } from '../../../shared/application/actor.js';
import { ConflictError, ValidationError } from '../../../shared/application/errors.js';
import type { Cache, TransactionRunner, Tx } from '../../../shared/application/ports.js';
import type { AuditService } from '../../audit/index.js';
import {
  SETTING_DEFAULTS,
  isEditable,
  parseSetting,
  type EditableSettingKey,
} from '../domain/settings.js';

// Platform settings (PP1.13-S03a; ADM-01, TRS-06; D-574). Values are cached for 30 seconds in Redis
// (shared by every instance) and the cache entry is dropped on each change. A change is validated
// against its key's schema and audited with the old and new values; the same value again changes
// nothing. A stored value that no longer fits its schema reads as the default.

const CACHE_SECONDS = 30;
const cacheKey = (key: SettingKey) => `settings:v1:${key}`;

export interface SettingsRepository {
  find(key: string, tx?: Tx): Promise<{ value: unknown; updatedAt: Date } | null>;
  all(): Promise<{ key: string; value: unknown; updatedAt: Date }[]>;
  save(tx: Tx, key: string, value: unknown, updatedBy: string): Promise<Date>;
}

export class SettingsService {
  constructor(
    private readonly deps: {
      repo: SettingsRepository;
      cache: Cache;
      audit: Pick<AuditService, 'record' | 'lockForWrite'>;
      tx: TransactionRunner;
      /** The current version of each legal document (the read-only key). */
      legalVersions: () => Promise<Record<string, string>>;
    },
  ) {}

  async get<K extends SettingKey>(key: K): Promise<SettingValues[K]> {
    if (!isEditable(key)) return (await this.deps.legalVersions()) as SettingValues[K];
    const cached = await this.deps.cache.get<{ v: SettingValues[K] }>(cacheKey(key));
    if (cached) return cached.v;
    const value = this.valueOf(key, (await this.deps.repo.find(key))?.value);
    await this.deps.cache.set(cacheKey(key), { v: value }, CACHE_SECONDS);
    return value as SettingValues[K];
  }

  async list(): Promise<AdminSetting[]> {
    const rows = new Map((await this.deps.repo.all()).map((r) => [r.key, r]));
    const legal = await this.deps.legalVersions();
    return SETTING_KEYS.map((key) => {
      if (!isEditable(key)) return { key, value: legal, readOnly: true, updatedAt: null };
      const row = rows.get(key);
      return {
        key,
        value: this.valueOf(key, row?.value),
        readOnly: false,
        updatedAt: row?.updatedAt.toISOString() ?? null,
      };
    });
  }

  /** Changes a setting (admin with recent re-authentication, checked by the route). */
  async set(
    actor: Actor & { userId: string },
    key: SettingKey,
    raw: unknown,
  ): Promise<AdminSetting> {
    if (!isEditable(key)) throw new ConflictError('SETTING_READ_ONLY');
    const parsed = parseSetting(key, raw);
    if (!parsed.ok) throw new ValidationError({ value: parsed.problems });
    const updatedAt = await this.deps.tx.run(async (tx) => {
      await this.deps.audit.lockForWrite(tx);
      const row = await this.deps.repo.find(key, tx);
      const before = this.valueOf(key, row?.value);
      if (JSON.stringify(before) === JSON.stringify(parsed.value)) return row?.updatedAt ?? null;
      const at = await this.deps.repo.save(tx, key, parsed.value, actor.userId);
      await this.deps.audit.record(tx, {
        actor,
        action: 'settings.value.updated',
        targetType: 'setting',
        targetId: key,
        metadata: { before, after: parsed.value },
      });
      return at;
    });
    await this.deps.cache.del(cacheKey(key));
    return {
      key,
      value: parsed.value,
      readOnly: false,
      updatedAt: updatedAt?.toISOString() ?? null,
    };
  }

  private valueOf(key: EditableSettingKey, stored: unknown): unknown {
    if (stored === undefined) return SETTING_DEFAULTS[key];
    const parsed = parseSetting(key, stored);
    return parsed.ok ? parsed.value : SETTING_DEFAULTS[key];
  }
}
