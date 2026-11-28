import type { AppealContextDto } from '@ayoungvest/shared';

import { apiFetch } from '@/shared/api/client';

// Appeals for the person an action affected (PP1.11-S10a; the API is S06a): by the action's id
// when signed in, or by the emailed single-use token when signed out.

export type AppealKey = { actionId: string } | { token: string };
const query = (key: AppealKey) =>
  'token' in key
    ? `token=${encodeURIComponent(key.token)}`
    : `actionId=${encodeURIComponent(key.actionId)}`;

export const getAppealContext = (key: AppealKey) =>
  apiFetch<AppealContextDto>(`/appeals/context?${query(key)}`);

export const sendAppeal = (key: AppealKey, message: string) =>
  apiFetch<{ id: string }>('/appeals', { method: 'POST', body: { ...key, message } });
