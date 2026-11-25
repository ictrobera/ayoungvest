import { REPORTABLE_NOW, type ReportTargetType } from '@ayoungvest/shared';

// Reporting limits (PP1.11-S01b; TRS-01, D-b): an item that can be reported now, one report per
// person and item, REPORTS_PER_USER_PER_DAY per person in the last 24 hours, never one's own item.

export type ReportRefusal = 'NOT_REPORTABLE_YET' | 'OWN_ITEM' | 'ALREADY_REPORTED' | 'DAILY_LIMIT';

export function canReport(input: {
  targetType: ReportTargetType;
  reporterId: string;
  ownerId: string | null;
  alreadyReported: boolean;
  reportsInLastDay: number;
  dailyLimit: number;
}): { ok: true } | { ok: false; reason: ReportRefusal } {
  if (!REPORTABLE_NOW.includes(input.targetType)) {
    return { ok: false, reason: 'NOT_REPORTABLE_YET' };
  }
  if (input.ownerId === input.reporterId) return { ok: false, reason: 'OWN_ITEM' };
  if (input.alreadyReported) return { ok: false, reason: 'ALREADY_REPORTED' };
  if (input.reportsInLastDay >= input.dailyLimit) return { ok: false, reason: 'DAILY_LIMIT' };
  return { ok: true };
}
