import type { MyReportDto, ReportReason, ReportTargetType } from '@ayoungvest/shared';

import { apiFetch } from '@/shared/api/client';

// Reporting calls (PP1.11-S07a; the API is S03a, S03b).

export const sendReport = (input: {
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  details: string;
}) => apiFetch<{ id: string }>('/reports', { method: 'POST', body: input });

export const listMyReports = (cursor?: string) =>
  apiFetch<{ data: MyReportDto[]; nextCursor: string | null }>(
    `/me/reports${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
  );
