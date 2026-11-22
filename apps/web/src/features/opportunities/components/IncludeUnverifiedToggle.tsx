import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { getOpportunityPreferences, setOpportunityPreferences } from '../api';

import { useSession } from '@/features/auth/useSession';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { Label } from '@/shared/ui/label';
import { Switch } from '@/shared/ui/switch';
import { showToast } from '@/shared/ui/toast';

// "Include unverified" (PP1.10-S06b, D-422): for signed-in members, off by default. Search always
// shows both; the setting only lets unverified listings into the suggestions on the home feed
// (and, later, alerts and AI Mentor). It takes effect at once (picks are built fresh).

const ID = 'include-unverified';

export function IncludeUnverifiedToggle() {
  const { t } = useTranslation(['opportunities', 'errors']);
  const signedIn = !!useSession().data?.user;
  const queryClient = useQueryClient();
  const preferences = useQuery({
    queryKey: keys.opportunities.preferences(),
    queryFn: getOpportunityPreferences,
    enabled: signedIn,
  });
  const save = useMutation({
    mutationFn: (includeUnverified: boolean) => setOpportunityPreferences({ includeUnverified }),
    onSuccess: (data) => {
      queryClient.setQueryData(keys.opportunities.preferences(), data);
      void queryClient.invalidateQueries({ queryKey: keys.feed.all() });
    },
    onError: (error) => {
      const { key, values } = errorMessage(error);
      void showToast((toast) => toast.error(t(key, values ?? {})));
    },
  });
  if (!signedIn || !preferences.data) return null;
  return (
    <div className="flex flex-col gap-1 rounded-md border p-3">
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={ID}>{t('opportunities:preference.label')}</Label>
        <Switch
          id={ID}
          checked={preferences.data.includeUnverified}
          disabled={save.isPending}
          aria-describedby={`${ID}-hint`}
          onCheckedChange={(next) => save.mutate(next)}
        />
      </div>
      <p id={`${ID}-hint`} className="text-sm text-muted-foreground">
        {t('opportunities:preference.hint')}
      </p>
    </div>
  );
}
