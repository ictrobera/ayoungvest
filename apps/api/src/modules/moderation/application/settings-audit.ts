import type { TransactionRunner } from '../../../shared/application/ports.js';
import type { AuditService } from '../../audit/index.js';

// Changes to the opportunity report settings are audit-logged (PP1.11-S01a, D-447 answers 3 and
// A). They are Render settings, so the API sees a change only when it starts: it compares the
// values with the last ones it recorded and writes an entry when they differ (actor "system").
// The entry records that a change happened, not who made it in Render.

export const SETTINGS_AUDIT_ACTION = 'config.moderation_settings.changed';
const TARGET = { targetType: 'config', targetId: 'moderation_settings' } as const;

export type AuditedSettings = Readonly<Record<string, number>>;

function sameValues(a: AuditedSettings, b: AuditedSettings): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((key) => a[key] === b[key]);
}

function lastRecorded(metadata: unknown): AuditedSettings | null {
  if (metadata === null || typeof metadata !== 'object') return null;
  const values = (metadata as { new?: unknown }).new;
  return values !== null && typeof values === 'object' ? (values as AuditedSettings) : null;
}

/** Returns true when an entry was written (first start, or a value changed). */
export async function auditSettingChanges(deps: {
  audit: AuditService;
  tx: TransactionRunner;
  current: AuditedSettings;
}): Promise<boolean> {
  return deps.tx.run(
    async (tx) => {
      // The chain lock first, so two instances starting together write at most one entry.
      await deps.audit.lockForWrite(tx);
      const { items } = await deps.audit.list({ action: SETTINGS_AUDIT_ACTION }, undefined, 1);
      const previous = lastRecorded(items[0]?.metadata);
      if (previous && sameValues(previous, deps.current)) return false;
      await deps.audit.record(tx, {
        actor: 'system',
        action: SETTINGS_AUDIT_ACTION,
        ...TARGET,
        reason: previous ? 'settings changed since the last start' : 'first recorded values',
        metadata: { old: previous, new: { ...deps.current } },
      });
      return true;
      // At start-up the pool is empty and the first connection can be slow (D-566).
    },
    { maxWaitMs: 10_000 },
  );
}
