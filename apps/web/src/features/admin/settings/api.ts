import type {
  AdminSetting,
  AdminSettingsResponse,
  RuntimeLimit,
  SettingKey,
  TeamCapStatus,
} from '@ayoungvest/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ReauthCancelledError, useReauth } from '@/features/auth/useReauth';
import { isApiError } from '@/shared/api/api-error';
import { apiFetch } from '@/shared/api/client';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { showToast } from '@/shared/ui/toast';

// Platform settings calls (PP1.13-S05a; ADM-01; D-574, D-582): read every key, change one after
// the password check (`withReauth`), "Setting saved." on success. The runtime limits and a
// project's team cap (S05b). Type-only imports from shared.

export const getSettings = () => apiFetch<AdminSettingsResponse>('/admin/settings');

export const putSetting = (key: SettingKey, value: unknown) =>
  apiFetch<AdminSetting>(`/admin/settings/${key}`, { method: 'PUT', body: { value } });

export function useSettings() {
  return useQuery({ queryKey: keys.admin.settings(), queryFn: getSettings });
}

/** The 422 codes of a rejected value (`details.fieldErrors.value`), or none. */
function valueCodes(error: unknown): string[] {
  if (!isApiError(error) || error.status !== 422) return [];
  const details = error.details as { fieldErrors?: { value?: string[] } } | undefined;
  return details?.fieldErrors?.value ?? [];
}

/**
 * Saves one key. `problems` holds the codes the server (or the form's own check) found; `failure`
 * any other error, already in words. A cancelled password dialog changes nothing.
 */
export function useSaveSetting(key: SettingKey) {
  const { t } = useTranslation(['admin', 'errors']);
  const queryClient = useQueryClient();
  const { withReauth, dialog } = useReauth();
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [failure, setFailure] = useState<string | null>(null);

  const save = async (value: unknown): Promise<boolean> => {
    setBusy(true);
    setProblems([]);
    setFailure(null);
    try {
      await withReauth(() => putSetting(key, value));
      await queryClient.invalidateQueries({ queryKey: keys.admin.settings() });
      void showToast((toast) => toast.success(t('admin:settings.saved')));
      return true;
    } catch (error) {
      if (error instanceof ReauthCancelledError) return false;
      const codes = valueCodes(error);
      if (codes.length > 0) setProblems(codes);
      else {
        const { key: message, values } = errorMessage(error);
        setFailure(t(message, values ?? {}));
      }
      return false;
    } finally {
      setBusy(false);
    }
  };

  return { save, busy, problems, setProblems, failure, dialog };
}

export const getRuntimeLimits = () => apiFetch<RuntimeLimit[]>('/admin/runtime-limits');

export function useRuntimeLimits() {
  return useQuery({ queryKey: keys.admin.runtimeLimits(), queryFn: getRuntimeLimits });
}

export const getTeamCap = (projectId: string) =>
  apiFetch<TeamCapStatus>(`/admin/projects/${encodeURIComponent(projectId)}/team-cap`);

/** P1.7's audited change (reason required); null goes back to the default (D-584 answer 5). */
export const putTeamCap = (projectId: string, cap: number | null, reason: string) =>
  apiFetch<{ cap: number | null }>(`/admin/projects/${encodeURIComponent(projectId)}/team-cap`, {
    method: 'PUT',
    body: { cap, reason },
  });

export function useTeamCap(projectId: string | null) {
  return useQuery({
    queryKey: keys.admin.teamCap(projectId ?? ''),
    queryFn: () => getTeamCap(projectId!),
    enabled: projectId !== null,
    // A project that isn't there won't appear on a second try.
    retry: false,
  });
}
