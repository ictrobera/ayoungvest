import { isNotificationType, type NotificationType } from '@ayoungvest/shared';

import { NOTIFICATION_RULES } from './notification-types.js';

// Notification commands and their checks (PP1.4-S01). A notification stores the type, IDs and
// non-personal codes only (A-8); names and content are looked up when the list is read (S02).

export type NotificationTarget = { type: string; id: string };
export type NotificationData = Record<string, string | number | boolean>;

export type NotifyCommand = {
  kind: 'notify';
  type: NotificationType;
  recipientId: string;
  actorId?: string | null;
  target?: NotificationTarget | null;
  data?: NotificationData;
};
export type RetractCommand = {
  kind: 'retract';
  type: NotificationType;
  recipientId: string;
  actorId: string;
  target: NotificationTarget;
};
export type MarkReadByTargetCommand = {
  kind: 'mark-read-by-target';
  userId: string;
  target: NotificationTarget;
  types?: readonly NotificationType[];
};
export type DeleteForTargetCommand = {
  kind: 'delete-for-target';
  target: NotificationTarget;
  types: readonly NotificationType[];
};
export type NotificationCommand =
  NotifyCommand | RetractCommand | MarkReadByTargetCommand | DeleteForTargetCommand;

export class NotificationRuleError extends Error {
  override readonly name = 'NotificationRuleError';
}

/** `like.created:post:<id>` — the key of an unread group (generic; only likes group, D-b). */
export function groupKey(type: NotificationType, target: NotificationTarget | null | undefined) {
  if (!NOTIFICATION_RULES[type].groupByTarget) return null;
  if (!target) throw new NotificationRuleError(`${type} needs a target to group by`);
  return `${type}:${target.type}:${target.id}`;
}

/** Self-actions never notify (plan T2). */
export const isSelfAction = (command: { actorId?: string | null; recipientId: string }) =>
  !!command.actorId && command.actorId === command.recipientId;

/** Codes and IDs only: unknown types, unknown keys and long strings are refused (A-8). */
export function checkCommand(command: NotifyCommand): void {
  if (!isNotificationType(command.type)) {
    throw new NotificationRuleError(`unknown notification type ${String(command.type)}`);
  }
  const allowed = NOTIFICATION_RULES[command.type].dataKeys;
  for (const [key, value] of Object.entries(command.data ?? {})) {
    if (!allowed.includes(key)) throw new NotificationRuleError(`${command.type}: data.${key}`);
    if (typeof value === 'string' && !/^[\w.:-]{1,64}$/.test(value)) {
      throw new NotificationRuleError(`${command.type}: data.${key} must be a code or an ID`);
    }
  }
}
