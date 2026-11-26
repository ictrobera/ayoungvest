import { caseActionSchema } from '@ayoungvest/shared';

import { loadConfig } from '../config/env.js';
import { buildContainer, type Container } from '../container.js';
import { moderationService } from '../modules/moderation/index.js';
import { registerModerationHooks } from '../modules/moderation-hooks.js';

import { argValue, isMain, UsageError } from './cli.js';

// `npm run moderation:act -w @ayoungvest/api -- --target <userId> --action <warn_user|suspend_user|
// ban_user|unsuspend_user> --reason "<…>" --reason-code <code> [--until <ISO time>] --operator
// "<name and reason for access>"` (PP1.11-S05b, D-487): an account action against the only admin,
// whom nobody else may act on. Server-side only; audited as the system with the operator's note.
// Refused for anyone who is not the only admin (they go through the normal routes).

const USAGE =
  'usage: npm run moderation:act -- --target <userId> --action <action> --reason "<reason>" ' +
  '--reason-code <code> [--until <ISO time>] --operator "<name and reason for access>"';

export async function moderationAct(container: Container, args: readonly string[]) {
  const target = argValue(args, 'target');
  const operator = argValue(args, 'operator')?.trim();
  if (!target || !operator || operator.length < 5) throw new UsageError(USAGE);
  const parsed = caseActionSchema.safeParse({
    action: argValue(args, 'action'),
    reason: argValue(args, 'reason'),
    reasonCode: argValue(args, 'reason-code') ?? null,
    until: argValue(args, 'until') ?? null,
  });
  if (!parsed.success) throw new UsageError(`${USAGE}\n${parsed.error.message}`);
  registerModerationHooks(container);
  const { actionIds } = await moderationService(container).actAsSystem(
    target,
    parsed.data,
    operator,
  );
  return `${parsed.data.action} recorded as action ${actionIds[0]}.`;
}

if (isMain(import.meta.url)) {
  const container = buildContainer(loadConfig(), { service: 'worker' });
  try {
    console.log(`moderation:act: ${await moderationAct(container, process.argv.slice(2))}`);
  } catch (error) {
    console.error(`moderation:act: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  } finally {
    await container.lifecycle.shutdown();
  }
}
