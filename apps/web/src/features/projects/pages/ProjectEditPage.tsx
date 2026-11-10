import type { ProjectStatus } from '@ayoungvest/shared';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { BasicsSection } from '../edit/BasicsSection';
import { useProject } from '../hooks';

import { isApiError } from '@/shared/api/api-error';
import { NotFoundPage } from '@/shared/components/NotFoundPage';
import { PageMeta } from '@/shared/components/PageMeta';
import type { SkeletonVariant } from '@/shared/components/states/LoadingSkeleton';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { Badge } from '@/shared/ui/badge';

// /projects/:id/edit (PP1.6-S09, PRJ-04): the team's editor, one section at a time, with the
// project's status. Only editors get the section versions; anyone else sees "not found", like
// the API. Archived projects are read-only. S10 adds the other sections.

const DETAIL: SkeletonVariant = 'detail';
const BADGE: Record<ProjectStatus, 'secondary' | 'default' | 'outline'> = {
  draft: 'secondary',
  published: 'default',
  archived: 'outline',
};

export function ProjectEditPage() {
  const { t } = useTranslation(['projects', 'errors']);
  const { id = '' } = useParams();
  const project = useProject(id);
  // Hidden, private to this member or unknown: the same page as any missing address.
  const { error } = project;
  if (isApiError(error) && (error.status === 404 || error.status === 403)) return <NotFoundPage />;
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6 py-6">
      <PageMeta title={t('projects:edit.title')} />
      <QueryBoundary query={project} skeleton={DETAIL}>
        {(data) =>
          data.sectionVersions ? (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl font-semibold tracking-tight">
                  {t('projects:edit.title')}
                </h1>
                <Badge variant={BADGE[data.status]}>{t(`projects:status.${data.status}`)}</Badge>
              </div>
              {data.status === 'archived' && (
                <p role="status" className="text-sm text-muted-foreground">
                  {t('errors:PROJECT_ARCHIVED')}
                </p>
              )}
              <BasicsSection project={data} readOnly={data.status === 'archived'} />
            </>
          ) : (
            <NotFoundPage />
          )
        }
      </QueryBoundary>
    </section>
  );
}
