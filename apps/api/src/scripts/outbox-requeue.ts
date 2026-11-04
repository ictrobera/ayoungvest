import { auditService } from '../modules/audit/index.js';
import { requeueDeadEvents } from '../shared/infrastructure/outbox.js';

import { argValue, isMain, runCli, UsageError, type CliDeps } from './cli.js';

// `npm run outbox:requeue -w @ayoungvest/api -- (--id <event id> | --all-dead) --reason "…"`
// (PP1.2-S02, D-180, D-252): resets dead-lettered outbox events for delivery and writes one audit
// entry per run (`outbox.events.requeue`, actor system, the event ids in metadata). At most 500
// events per run. Check `last_error` (npm run outbox:status) and fix the cause first.
export const REQUEUE_LIMIT = 500;
const USAGE = 'usage: npm run outbox:requeue -- (--id <event id> | --all-dead) --reason "<why>"';

export async function requeueOutbox(deps: CliDeps, args: readonly string[]): Promise<string> {
  const id = argValue(args, 'id');
  const all = args.includes('--all-dead');
  const reason = argValue(args, 'reason')?.trim();
  if (Boolean(id) === all) throw new UsageError(USAGE);
  if (!reason || reason.length < 5 || reason.length > 500) {
    throw new UsageError(`a --reason of 5–500 characters is required. ${USAGE}`);
  }
  const audit = auditService(deps);
  const ids = await deps.tx.run(async (tx) => {
    const reset = await requeueDeadEvents(tx, {
      ...(id ? { ids: [id] } : {}),
      limit: REQUEUE_LIMIT,
    });
    if (reset.length === 0) return reset;
    await audit.record(tx, {
      actor: 'system',
      action: 'outbox.events.requeue',
      targetType: 'outbox_event',
      targetId: id ?? 'dead-letter',
      reason,
      metadata: { eventIds: reset, count: reset.length },
    });
    return reset;
  });
  if (ids.length === 0) {
    throw new UsageError(id ? `event ${id} is not dead-lettered.` : 'no dead-lettered events.');
  }
  return `${ids.length} event(s) requeued.`;
}

if (isMain(import.meta.url)) {
  await runCli('outbox:requeue', (deps) => requeueOutbox(deps, process.argv.slice(2)));
}
