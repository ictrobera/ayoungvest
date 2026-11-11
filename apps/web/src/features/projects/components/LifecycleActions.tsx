import type { ProjectDto } from '@ayoungvest/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { archiveProject, deleteProject } from '../api';
import { useLifecycle } from '../hooks';

import { ROUTES } from '@/app/routes';
import { useSession } from '@/features/auth/useSession';
import { errorMessage } from '@/shared/api/error-messages';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { showToast } from '@/shared/ui/toast';

// Archive, unarchive and delete (PP1.6-S14, PRJ-01, D-i, D-302 A-7). The owner archives a published
// project (read-only, still visible at its level) and brings it back; deleting asks for the
// project name typed exactly and can be undone from My projects for 30 days. Admins also archive
// once P1.7 adds team roles; until then the team is the owner.

const CONFIRM_ID = 'delete-project-name';
const ARCHIVED = 'projects:lifecycle.archived';
const UNARCHIVED = 'projects:lifecycle.unarchived';
const DELETED_TAB = `${ROUTES.myProjects}?tab=deleted`;

export function LifecycleActions({ project }: { project: ProjectDto }) {
  const { t } = useTranslation(['projects', 'common']);
  const navigate = useNavigate();
  const me = useSession().data?.user?.id;
  const [deleting, setDeleting] = useState(false);
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const archive = useLifecycle(project.id, (on: boolean) => archiveProject(project.id, on));
  const remove = useLifecycle(project.id, (name: string) => deleteProject(project.id, name));
  if (!me || me !== project.owner.id) return null;

  const run = async (step: () => Promise<unknown>, done: string) => {
    setProblem(null);
    try {
      await step();
      showToast((toast) => toast.success(t(done)));
      return true;
    } catch (error) {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
      return false;
    }
  };
  const confirmDelete = async () => {
    const ok = await run(() => remove.mutateAsync(typed), 'projects:lifecycle.deleted');
    if (ok) await navigate(DELETED_TAB);
  };
  const matches = typed.trim() === project.title.trim();

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {project.status !== 'draft' && (
          <Button
            variant="outline"
            size="sm"
            disabled={archive.isPending}
            onClick={() => {
              const on = project.status === 'published';
              void run(() => archive.mutateAsync(on), on ? ARCHIVED : UNARCHIVED);
            }}
          >
            {t(
              project.status === 'published'
                ? 'projects:lifecycle.archive'
                : 'projects:lifecycle.unarchive',
            )}
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={() => setDeleting(true)}>
          {t('projects:lifecycle.delete')}
        </Button>
      </div>
      <div role="alert" className="text-sm text-destructive empty:hidden">
        {!deleting && problem}
      </div>
      {deleting && (
        <Dialog open onOpenChange={(open) => !open && setDeleting(false)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('projects:lifecycle.deleteTitle')}</DialogTitle>
              <DialogDescription>{t('projects:lifecycle.deleteText')}</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              <Label htmlFor={CONFIRM_ID}>
                {t('projects:lifecycle.typeName', { title: project.title })}
              </Label>
              <Input
                id={CONFIRM_ID}
                value={typed}
                autoComplete="off"
                onChange={(event) => setTyped(event.target.value)}
              />
            </div>
            <div role="alert" className="text-sm text-destructive empty:hidden">
              {problem}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeleting(false)}>
                {t('common:actions.cancel')}
              </Button>
              <Button
                variant="destructive"
                disabled={!matches || remove.isPending}
                onClick={() => void confirmDelete()}
              >
                {t('projects:lifecycle.delete')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
