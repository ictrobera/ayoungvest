import type {
  AdminUser,
  AdminUserDetail,
  AuditEvent,
  AuditVerifyResponse,
  SetRolesRequest,
  SetRolesResponse,
  SystemStatus,
  SystemTestErrorResponse,
} from '@ayoungvest/shared';

import { apiFetch } from '@/shared/api/client';

// Admin console calls (PP1.2-S03). Type-only imports from the shared package (D-200).

export type AuditFilters = Partial<
  Record<'actorId' | 'targetType' | 'targetId' | 'action', string>
>;
export type AuditPage = { data: AuditEvent[]; nextCursor: string | null };

/** Query string from the non-empty values. */
function query(values: Record<string, string | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, value);
  const text = params.toString();
  return text ? `?${text}` : '';
}

export function listAuditEvents(filters: AuditFilters, cursor?: string): Promise<AuditPage> {
  return apiFetch<AuditPage>(`/admin/audit-events${query({ ...filters, cursor })}`);
}

export function verifyAuditChain(): Promise<AuditVerifyResponse> {
  return apiFetch<AuditVerifyResponse>('/admin/audit-events/verify');
}

export function getSystemStatus(): Promise<SystemStatus> {
  return apiFetch<SystemStatus>('/admin/system/status');
}

/** One test error for error tracking (PP1.14-S00b, D-172); admins only, one a minute. */
export function sendTestError(): Promise<SystemTestErrorResponse> {
  return apiFetch<SystemTestErrorResponse>('/admin/system/test-error', { method: 'POST' });
}

// Users (PP1.2-S04): search and detail for admins and moderators.

export type UserFilters = Partial<Record<'q' | 'role' | 'status', string>>;
export type UsersPage = { data: AdminUser[]; nextCursor: string | null };

export function searchUsers(filters: UserFilters, cursor?: string): Promise<UsersPage> {
  return apiFetch<UsersPage>(`/admin/users${query({ ...filters, cursor })}`);
}

export function getUser(id: string): Promise<AdminUserDetail> {
  return apiFetch<AdminUserDetail>(`/admin/users/${encodeURIComponent(id)}`);
}

/** Admins only, after a recent password re-entry (PP1.2-S05); audited with the reason. */
export function setUserRoles(id: string, body: SetRolesRequest): Promise<SetRolesResponse> {
  return apiFetch<SetRolesResponse>(`/admin/users/${encodeURIComponent(id)}/roles`, {
    method: 'PUT',
    body,
  });
}
