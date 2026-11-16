import type { ProjectDto } from '@ayoungvest/shared';
import { useTranslation } from 'react-i18next';

import { useUpdates } from '../hooks';

import { UpdateCard } from './UpdateCard';
import { UpdateComposer } from './UpdateComposer';

import { errorMessage } from '@/shared/api/error-messages';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';

// The progress log on a project page (PP1.8-S20, PRJ-08): dated updates, newest first, 20 at a
// time, for readers with the full project. Owners, admins and editors of a published project get
// the update box; an archived project's log is read-only. Empty, it says what will appear here
// (approved, empty-states row 9 for the team).

export function ProgressLog({ project }: { project: ProjectDto }) {
  const { t } = useTranslation(['projects', 'errors', 'common']);
  const updates = useUpdates(project.id);
  const permission = project.myPermission ?? null;
  const team = permission === 'owner' || permission === 'admin' || permission === 'editor';
  const canPost = team && project.status === 'published';
  const list = updates.data?.pages.flatMap((p) => p.data) ?? [];

  return (
    <section aria-labelledby="updates-title" className="flex flex-col gap-4">
      <h2 id="updates-title" className="text-lg font-semibold">
        {t('projects:updates.title')}
      </h2>
      {canPost && <UpdateComposer projectId={project.id} />}
      {updates.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : updates.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {t(errorMessage(updates.error).key)}
        </p>
      ) : list.length === 0 ? (
        <div className="text-sm">
          <p className="font-medium">{t('projects:empty.ownUpdates.title')}</p>
          {canPost && (
            <p className="text-muted-foreground">{t('projects:empty.ownUpdates.text')}</p>
          )}
        </div>
      ) : (
        <ul className="flex flex-col gap-4">
          {list.map((update) => (
            <li key={update.id}>
              <UpdateCard
                update={update}
                permission={permission}
                readOnly={project.status === 'archived'}
              />
            </li>
          ))}
        </ul>
      )}
      {updates.hasNextPage && (
        <Button
          type="button"
          variant="outline"
          className="self-start"
          disabled={updates.isFetchingNextPage}
          onClick={() => void updates.fetchNextPage()}
        >
          {t('common:actions.showMore')}
        </Button>
      )}
    </section>
  );
}
