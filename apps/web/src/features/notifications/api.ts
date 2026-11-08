import type { NotificationsPage, ReadAllResult } from '@ayoungvest/shared';

import { apiFetch } from '@/shared/api/client';

// Notification calls (PP1.4-S03; the API is PP1.4-S02). Type-only imports from shared (D-200).

export function getUnreadCount(): Promise<{ count: number }> {
  return apiFetch<{ count: number }>('/notifications/unread-count');
}

export function listNotifications(
  unreadOnly: boolean,
  cursor: string | undefined,
): Promise<NotificationsPage> {
  const params = new URLSearchParams();
  if (unreadOnly) params.set('unreadOnly', 'true');
  if (cursor) params.set('cursor', cursor);
  const query = params.toString();
  return apiFetch<NotificationsPage>(`/notifications${query ? `?${query}` : ''}`);
}

export const markSeen = () => apiFetch<void>('/notifications/seen', { method: 'POST' });

export const markRead = (id: string) =>
  apiFetch<void>(`/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });

export const readAll = () => apiFetch<ReadAllResult>('/notifications/read-all', { method: 'POST' });

export const undoReadAll = (undoToken: string) =>
  apiFetch<{ count: number }>('/notifications/read-all/undo', {
    method: 'POST',
    body: { undoToken },
  });
