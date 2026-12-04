import type { ProjectStatus } from '@ayoungvest/shared';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';

import { FeatureOptOutToggle } from '../components/FeatureOptOutToggle';
import { LifecycleActions } from '../components/LifecycleActions';
import { PublishBar } from '../components/PublishBar';
import { BasicsSection } from '../edit/BasicsSection';
import { DetailsSection } from '../edit/DetailsSection';
import { LinksSection } from '../edit/LinksSection';
import { LocationSection } from '../edit/LocationSection';
import { MediaSection } from '../edit/MediaSection';
import { SaveStatus, SaveStatusProvider } from '../edit/save-status';
import { SkillsSection } from '../edit/SkillsSection';
import { TagsSection } from '../edit/TagsSection';
import { useProject } from '../hooks';

import { ROUTES } from '@/app/routes';
import { isApiError } from '@/shared/api/api-error';
import { DesignationNotice } from '@/shared/components/DesignationNotice';
import { NotFoundPage } from '@/shared/components/NotFoundPage';
import { PageMeta } from '@/shared/components/PageMeta';
import type { SkeletonVariant } from '@/shared/components/states/LoadingSkeleton';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { Badge } from '@/shared/ui/badge';

// /projects/:id/edit (PP1.6-S09, PRJ-04): the team's editor, one section at a time, with the
// project's status. Only editors get the section versions; anyone else sees "not found", like
// the API. Archived projects are read-only. Six sections (S09, S10), each saved on its own.

const DETAIL: SkeletonVariant = 'detail';
const SECTIONS = [
  ['basics', BasicsSection],
  ['details', DetailsSection],
  ['location', LocationSection],
  ['tags', TagsSection],
  ['skills', SkillsSection],
  ['links', LinksSection],
  ['media', MediaSection],
] as const;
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
            <SaveStatusProvider>
              {/* Pinned under the top bar, so the save status stays in view (S11). */}
              <div className="sticky top-14 z-30 -mx-4 flex flex-wrap items-center gap-3 border-b bg-background px-4 py-3">
                <h1 className="text-2xl font-semibold tracking-tight">
                  {t('projects:edit.title')}
                </h1>
                <Badge variant={BADGE[data.status]}>{t(`projects:status.${data.status}`)}</Badge>
                <div className="ms-auto">
                  <SaveStatus />
                </div>
              </div>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <PublishBar project={data} />
                <LifecycleActions project={data} />
              </div>
              <FeatureOptOutToggle project={data} />
              {/* LEG-03 (PP1.14-S04): publishing here isn't startup designation. */}
              <DesignationNotice variant="project" />
              <Link to={ROUTES.myProjects} className="self-start text-sm text-primary underline">
                {t('projects:mine.title')}
              </Link>
              {data.status === 'archived' && (
                <p role="status" className="text-sm text-muted-foreground">
                  {t('errors:PROJECT_ARCHIVED')}
                </p>
              )}
              {SECTIONS.map(([name, Section]) => (
                <Section key={name} project={data} readOnly={data.status === 'archived'} />
              ))}
            </SaveStatusProvider>
          ) : (
            <NotFoundPage />
          )
        }
      </QueryBoundary>
    </section>
  );
}
