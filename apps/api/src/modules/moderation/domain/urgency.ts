import type { ReportReason } from '@ayoungvest/shared';

// Urgent cases (PP1.11-S01b; TRS-03, D-b, D-449 answer 1): a case is urgent once any report has an
// urgent reason, and its review target counts from that first urgent report. The urgent reasons are
// the setting `moderation.urgentReasons` (PP1.13-S03a, D-574), which always holds "scam or fraud";
// a change applies to new reports only.

export type CaseUrgency = { urgent: boolean; reviewDueAt: Date | null };

const HOUR_MS = 3_600_000;

export const NOT_URGENT: CaseUrgency = Object.freeze({ urgent: false, reviewDueAt: null });

/** The case's urgency after a report with `reason` arrives at `at`. */
export function urgencyAfterReport(
  current: CaseUrgency,
  reason: ReportReason,
  at: Date,
  reviewTargetHours: number,
  urgentReasons: readonly ReportReason[],
): CaseUrgency {
  if (current.urgent || !urgentReasons.includes(reason)) return current;
  return { urgent: true, reviewDueAt: new Date(at.getTime() + reviewTargetHours * HOUR_MS) };
}
