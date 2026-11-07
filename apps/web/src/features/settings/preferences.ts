import type { SessionUser, SettingsPatch } from '@ayoungvest/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { useSession, type Session } from '@/features/auth/useSession';
import { apiFetch } from '@/shared/api/client';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { useTheme, type Theme } from '@/shared/theme/ThemeProvider';
import { showToast } from '@/shared/ui/toast';

// Preferences on the server (PP1.3-S12, L10N-01, UI-04, D-h): language, calendar and theme follow
// a signed-in member to every device. PATCH /me/settings answers with the session user, which
// replaces the cached one, so dates, language and theme update at once.

function saveSettings(patch: SettingsPatch): Promise<SessionUser> {
  return apiFetch<SessionUser>('/me/settings', { method: 'PATCH', body: patch });
}

/** Saves settings for a signed-in member; a failure shows a toast. */
export function useSaveSettings() {
  const queryClient = useQueryClient();
  const { t } = useTranslation(['errors']);
  return useMutation({
    mutationFn: saveSettings,
    onSuccess: (user) =>
      queryClient.setQueryData<Session>(keys.session(), (session) =>
        session ? { ...session, user } : session,
      ),
    onError: (error) => {
      const { key, values } = errorMessage(error);
      void showToast((toast) => toast.error(t(key, values ?? {})));
    },
  });
}

/**
 * Choosing a theme (the top-bar menu and Preferences): applied at once; for a signed-in member also
 * saved on the server, and put back if that fails (D-h). Visitors keep it on this device only.
 */
export function useChooseTheme() {
  const { theme, setTheme } = useTheme();
  const signedIn = Boolean(useSession().data?.user);
  const save = useSaveSettings();
  return useCallback(
    (next: Theme) => {
      const previous = theme;
      setTheme(next);
      if (signedIn && next !== previous) {
        save.mutate({ theme: next }, { onError: () => setTheme(previous) });
      }
    },
    [theme, setTheme, signedIn, save],
  );
}
