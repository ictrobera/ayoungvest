import type { JoinRequestDto, JoinStatusDto } from '@ayoungvest/shared';

import { apiFetch } from '@/shared/api/client';

// Join request calls (PP1.7-S08, PRJ-10, PRJ-11, A-9). Type-only imports from the shared package.

const base = (id: string) => `/projects/${encodeURIComponent(id)}`;

export const getJoinStatus = (id: string) => apiFetch<JoinStatusDto>(`${base(id)}/my-join-status`);

export const requestToJoin = (id: string, body: { roleTitle: string; message: string }) =>
  apiFetch<{ id: string }>(`${base(id)}/join-requests`, { method: 'POST', body });

export const withdrawJoinRequest = (id: string, requestId: string) =>
  apiFetch<void>(`${base(id)}/join-requests/${encodeURIComponent(requestId)}`, {
    method: 'DELETE',
  });

export const listJoinRequests = (id: string, status: 'pending' | 'history') =>
  apiFetch<JoinRequestDto[]>(`${base(id)}/join-requests?status=${status}`);

export const answerJoinRequest = (
  id: string,
  requestId: string,
  answer: 'accept' | 'decline',
  note?: string,
) =>
  apiFetch<void>(`${base(id)}/join-requests/${encodeURIComponent(requestId)}/${answer}`, {
    method: 'POST',
    body: answer === 'decline' ? { note: note ?? '' } : {},
  });

export const setAcceptingJoinRequests = (
  id: string,
  body: { accepting: boolean; closePending: boolean },
) =>
  apiFetch<{ accepting: boolean }>(`${base(id)}/accepting-join-requests`, {
    method: 'PUT',
    body,
  });
