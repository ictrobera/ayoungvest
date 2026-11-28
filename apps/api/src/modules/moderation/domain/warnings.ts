import type { ModerationAction } from '@ayoungvest/shared';

// Warning history and the suspension suggestion (PP1.11-S01b; D-g, D-449 answer 4). No automatic
// escalation: at WARNING_SUGGEST_THRESHOLD warnings within WARNING_WINDOW_MONTHS the form suggests
// a suspension. Only warnings count, and overturned ones don't; the case view still shows every
// action in the window, grouped by reason group.

export type PastAction = {
  action: ModerationAction;
  reasonCategory: string | null;
  createdAt: Date;
  /** Overturned on appeal. */
  reversed: boolean;
};

export function windowStart(now: Date, months: number): Date {
  const start = new Date(now);
  start.setUTCMonth(start.getUTCMonth() - months);
  return start;
}

function inWindow(actions: readonly PastAction[], now: Date, months: number): PastAction[] {
  const start = windowStart(now, months).getTime();
  return actions.filter((a) => a.createdAt.getTime() >= start && a.createdAt <= now);
}

export function countingWarnings(
  actions: readonly PastAction[],
  now: Date,
  months: number,
): number {
  return inWindow(actions, now, months).filter((a) => a.action === 'warn_user' && !a.reversed)
    .length;
}

export const suggestSuspension = (warnings: number, threshold: number): boolean =>
  warnings >= threshold;

/** The window's actions by reason group, newest first in each group. */
export function historyByGroup(
  actions: readonly PastAction[],
  now: Date,
  months: number,
): Map<string, PastAction[]> {
  const groups = new Map<string, PastAction[]>();
  const newestFirst = inWindow(actions, now, months).sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  );
  for (const action of newestFirst) {
    const key = action.reasonCategory ?? 'other';
    groups.set(key, [...(groups.get(key) ?? []), action]);
  }
  return groups;
}
