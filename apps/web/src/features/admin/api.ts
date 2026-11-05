import type { AuditEvent } from '@ayoungvest/shared';

import { apiFetch } from '@/shared/api/client';

// Admin console calls (PP1.2-S03). Type-only imports from the shared package (D-200).

export type AuditFilters = Partial<
  Record<'actorId' | 'targetType' | 'targetId' | 'action', string>
>;
export type AuditPage = { data: AuditEvent[]; nextCursor: string | null };

export function listAuditEvents(filters: AuditFilters, cursor?: string): Promise<AuditPage> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  if (cursor) params.set('cursor', cursor);
  const query = params.toString();
  return apiFetch<AuditPage>(`/admin/audit-events${query ? `?${query}` : ''}`);
}
