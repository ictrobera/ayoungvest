import type { ProjectDto, ProjectSummaryDto } from '@ayoungvest/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ProjectImage } from './ProjectMedia';

import { profilePath } from '@/features/profile/resolve-param';
import { useDisplayNames } from '@/shared/hooks/useDisplayNames';
import { Badge } from '@/shared/ui/badge';

// The summary of a project (PP1.6-S15, PRJ-02, PRJ-03, PRJ-06): what every viewer who may see it
// gets, visitors of Public summary projects included: name, summary, type and stage (with the
// "as described by the team" note), sectors, location, support needed, owner and cover. No badges,
// scores, prices or investment elements (PRJ-14, PRJ-15). P1.7 and P1.9 reuse it in lists.

export function ProjectSummaryCard({
  project,
  actions,
}: {
  project: ProjectSummaryDto | ProjectDto;
  /** Follow, Edit: whatever the viewer may do. */
  actions?: ReactNode;
}) {
  const { t } = useTranslation(['projects', 'vocab']);
  const names = useDisplayNames();
  const cover = project.coverMediaId;
  const place = [project.city, project.countryCode && names.country(project.countryCode)]
    .filter(Boolean)
    .join(', ');
  const sectors = [project.primarySector, ...project.extraSectors];
  return (
    <section className="flex flex-col gap-4">
      {cover && (
        <ProjectImage
          projectId={project.id}
          mediaId={cover}
          alt={project.title}
          eager
          className="aspect-[2/1] w-full rounded-lg border object-cover"
        />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight break-words">{project.title}</h1>
        {project.status === 'archived' && (
          <Badge variant="outline">{t('projects:status.archived')}</Badge>
        )}
        <div className="ms-auto flex gap-2">{actions}</div>
      </div>
      <p className="text-lg">{project.summary}</p>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">{t('projects:form.type')}</dt>
          <dd>{t(`vocab:projectTypes.${project.type}`)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t('projects:form.stage')}</dt>
          <dd>{t(`vocab:projectStages.${project.stage}`)}</dd>
          <dd className="text-xs text-muted-foreground">{t('projects:stageDisclaimer')}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t('projects:page.sectors')}</dt>
          <dd>{sectors.map((code) => t(`vocab:sectors.${code}`)).join(', ')}</dd>
        </div>
        {place && (
          <div>
            <dt className="text-muted-foreground">{t('projects:edit.location')}</dt>
            <dd>{place}</dd>
          </div>
        )}
        {project.supportNeeded.length > 0 && (
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">{t('projects:form.supportNeeded')}</dt>
            <dd>
              {project.supportNeeded.map((code) => t(`vocab:supportNeeded.${code}`)).join(', ')}
            </dd>
          </div>
        )}
        <div>
          <dt className="text-muted-foreground">{t('projects:page.owner')}</dt>
          <dd>
            <Link to={profilePath(project.owner.id)} className="text-primary underline">
              {project.owner.displayName}
            </Link>
          </dd>
        </div>
      </dl>
    </section>
  );
}
