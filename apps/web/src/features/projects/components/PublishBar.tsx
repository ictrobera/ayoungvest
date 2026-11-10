import type { ProjectDto } from '@ayoungvest/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { unpublishProject } from '../api';
import { useProjectChange } from '../hooks';

import { PublishDialog } from './PublishDialog';

import { VerifyEmailPrompt } from '@/features/auth/components/VerifyEmailPrompt';
import { errorMessage } from '@/shared/api/error-messages';
import { Button } from '@/shared/ui/button';
import { showToast } from '@/shared/ui/toast';

// Publishing on the edit page (PP1.6-S13, PRJ-01, PRJ-06, ACC-03): a draft shows "Publish project";
// a published project shows who can see it, "Change visibility" and "Unpublish" (back to a
// private draft, the level kept). A member whose email isn't confirmed sees "Verify your email to
// publish" with the resend button instead (SRS scenario). Archive and delete come in S14.

const PUBLISH = 'publish';
const CHANGE = 'change';

export function PublishBar({ project }: { project: ProjectDto }) {
  const { t } = useTranslation(['projects']);
  const [dialog, setDialog] = useState<'publish' | 'change' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const unpublish = useProjectChange(project.id, () => unpublishProject(project.id));
  if (project.status === 'archived') return null;

  const onUnpublish = async () => {
    setProblem(null);
    try {
      await unpublish.mutateAsync(undefined);
      showToast((toast) => toast.success(t('projects:publish.unpublished')));
    } catch (error) {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <VerifyEmailPrompt text={t('projects:publish.verify')}>
        {project.status === 'draft' ? (
          <Button className="self-start" onClick={() => setDialog(PUBLISH)}>
            {t('projects:publish.submit')}
          </Button>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm">
              {t('projects:publish.current', {
                level: t(`projects:visibility.${project.visibility}.label`),
              })}
            </p>
            <Button variant="outline" size="sm" onClick={() => setDialog(CHANGE)}>
              {t('projects:publish.changeSubmit')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={unpublish.isPending}
              onClick={() => void onUnpublish()}
            >
              {t('projects:publish.unpublish')}
            </Button>
          </div>
        )}
      </VerifyEmailPrompt>
      <div role="alert" className="text-sm text-destructive empty:hidden">
        {problem}
      </div>
      {dialog && <PublishDialog project={project} mode={dialog} onClose={() => setDialog(null)} />}
    </div>
  );
}
