import type { ConnectionRequestResult, ConnectionStatusDto } from '@ayoungvest/shared';

import { apiFetch } from '@/shared/api/client';

// Network calls (PP1.5-S05; the API is PP1.5-S01–S04). Type-only imports from shared (D-200).

export const getConnectionStatus = (userId: string) =>
  apiFetch<ConnectionStatusDto>(`/me/connection-status/${encodeURIComponent(userId)}`);

export const sendRequest = (addresseeId: string, note: string) =>
  apiFetch<ConnectionRequestResult>('/connections/requests', {
    method: 'POST',
    body: { addresseeId, note },
  });

const request = (id: string) => `/connections/requests/${encodeURIComponent(id)}`;
export const acceptRequest = (id: string) =>
  apiFetch<void>(`${request(id)}/accept`, { method: 'POST' });
export const declineRequest = (id: string) =>
  apiFetch<void>(`${request(id)}/decline`, { method: 'POST' });
export const withdrawRequest = (id: string) => apiFetch<void>(request(id), { method: 'DELETE' });

export const removeConnection = (userId: string) =>
  apiFetch<void>(`/connections/${encodeURIComponent(userId)}`, { method: 'DELETE' });

const follows = (userId: string) => `/follows/user/${encodeURIComponent(userId)}`;
export const follow = (userId: string) => apiFetch<void>(follows(userId), { method: 'PUT' });
export const unfollow = (userId: string) => apiFetch<void>(follows(userId), { method: 'DELETE' });
