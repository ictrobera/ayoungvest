import { REPORTABLE_NOW, type ReportTargetType } from '@ayoungvest/shared';

import { ForbiddenError, NotFoundError } from '../../../shared/domain/errors.js';

import type { ModerationTarget } from './ports.js';

// The moderation targets, registered by their modules at start (modules/index.ts). Registering a
// type again replaces it (the API and the worker both register).

const targets = new Map<ReportTargetType, ModerationTarget>();

export function registerModerationTarget(type: ReportTargetType, target: ModerationTarget): void {
  targets.set(type, target);
}

/** The target for a type; throws when a reportable type was never registered (a wiring bug). */
export function moderationTarget(type: ReportTargetType): ModerationTarget {
  const target = targets.get(type);
  if (!target) throw new Error(`No moderation target registered for "${type}"`);
  return target;
}

/** Reportable types that have no target yet (checked by a test). */
export const missingTargets = (): ReportTargetType[] =>
  REPORTABLE_NOW.filter((type) => !targets.has(type));

/**
 * True when `open` succeeds, false when the module answers "not found" or "forbidden" (D-457: only
 * what the viewer can open now can be reported; a private project, for example, is forbidden).
 */
export async function canOpen(open: () => Promise<unknown>): Promise<boolean> {
  try {
    await open();
    return true;
  } catch (error) {
    if (error instanceof NotFoundError || error instanceof ForbiddenError) return false;
    throw error;
  }
}
