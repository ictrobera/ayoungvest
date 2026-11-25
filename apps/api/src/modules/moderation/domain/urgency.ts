import type { ReportReason } from '@ayoungvest/shared';

// Urgent cases (PP1.11-S01b; TRS-03, D-b, D-449 answer 1): a case is urgent once any report is
// "scam or fraud", and its review target counts from that first scam report.

export type CaseUrgency = { urgent: boolean; reviewDueAt: Date | null };

const HOUR_MS = 3_600_000;

export const NOT_URGENT: CaseUrgency = Object.freeze({ urgent: false, reviewDueAt: null });

/** The case's urgency after a report with `reason` arrives at `at`. */
export function urgencyAfterReport(
  current: CaseUrgency,
  reason: ReportReason,
  at: Date,
  reviewTargetHours: number,
): CaseUrgency {
  if (current.urgent || reason !== 'scam_fraud') return current;
  return { urgent: true, reviewDueAt: new Date(at.getTime() + reviewTargetHours * HOUR_MS) };
}
