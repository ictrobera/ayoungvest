import type { ProjectDto } from '@ayoungvest/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ROUTES } from '@/app/routes';
import { apiFetch } from '@/shared/api/client';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { Label } from '@/shared/ui/label';
import { Switch } from '@/shared/ui/switch';
import { showToast } from '@/shared/ui/toast';

// "Keep out of featured picks" (PP1.8-S19, PRJ-14; D-371): for the owner only, in the editor.
// Turning it on removes a pin at once and stops the AyoungVest team from featuring the project;
// turning it off lets it be considered again. The server checks the owner and audits each change.

const ID = 'feature-opt-out';

export function FeatureOptOutToggle({ project }: { project: ProjectDto }) {
  const { t } = useTranslation(['projects', 'errors']);
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (optOut: boolean) =>
      apiFetch<void>(`/projects/${encodeURIComponent(project.id)}/feature-opt-out`, {
        method: 'PUT',
        body: { optOut },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.projects.detail(project.id) }),
    onError: (error) => {
      const { key, values } = errorMessage(error);
      void showToast((toast) => toast.error(t(key, values ?? {})));
    },
  });
  if (project.myPermission !== 'owner') return null;
  return (
    <div className="flex flex-col gap-2 rounded-md border p-4">
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={ID}>{t('projects:featured.optOutLabel')}</Label>
        <Switch
          id={ID}
          checked={project.featureOptOut ?? false}
          disabled={save.isPending}
          aria-describedby={`${ID}-hint`}
          onCheckedChange={(next) => save.mutate(next)}
        />
      </div>
      <p id={`${ID}-hint`} className="text-sm text-muted-foreground">
        {t('projects:featured.optOutHint')}{' '}
        <Link to={ROUTES.featuredCriteria} className="underline underline-offset-4">
          {t('projects:featured.criteria')}
        </Link>
      </p>
    </div>
  );
}
