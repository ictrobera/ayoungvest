import {
  REASON_GROUP_OF,
  type ReasonGroup,
  type ReportReason,
  type ReportTargetType,
} from '@ayoungvest/shared';

// Cases (PP1.11-S01b): one open case per item, found by its active key; a report on an item with
// an open case attaches to it. Actions store the exact reason code and its group (D-447).

export const activeKey = (targetType: ReportTargetType, targetId: string): string =>
  `${targetType}:${targetId}`;

export const reasonGroupOf = (reason: ReportReason): ReasonGroup => REASON_GROUP_OF[reason];
