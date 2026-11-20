import type { ProjectResultDto } from '@ayoungvest/shared';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { projectPath, ROUTES } from '@/app/routes';
import { profilePath } from '@/features/profile/resolve-param';
import { useDisplayNames } from '@/shared/hooks/useDisplayNames';
import { Badge } from '@/shared/ui/badge';
import { buttonVariants } from '@/shared/ui/button';

// A Marketplace result (PP1.9-S10, PRJ-09, PRJ-06; D-b, D-c). Summary fields only, for everyone:
// name, summary, type, stage, sectors, location, support needed. Members also see the owner, the
// follower count and, when the keyword matched text the card doesn't show, a short piece of it
// with the words marked. Visitors get "Sign up to connect with this team". Archived projects show
// "Archived" and no support needed or sign-up prompt. The name opens the project page.

const FIELD_LABEL = {
  problem: 'projects:form.problem',
  solution: 'projects:form.solution',
  targetUsers: 'projects:form.targetUsers',
} as const;

/** The text with each searched word wrapped in <mark>, ignoring case. */
function Marked({ text, keyword }: { text: string; keyword: string }) {
  const words = keyword
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 1);
  if (words.length === 0) return <>{text}</>;
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  // Odd parts are the matches; each part is keyed by where it starts in the text.
  const parts = text
    .split(new RegExp(`(${escaped.join('|')})`, 'i'))
    .reduce<{ part: string; start: number; match: boolean }[]>((list, part, i) => {
      const last = list.at(-1);
      list.push({ part, start: last ? last.start + last.part.length : 0, match: i % 2 === 1 });
      return list;
    }, []);
  return (
    <>
      {parts.map(({ part, start, match }) =>
        match ? (
          <mark key={start} className="rounded-sm bg-primary/15 text-foreground">
            {part}
          </mark>
        ) : (
          <Fragment key={start}>{part}</Fragment>
        ),
      )}
    </>
  );
}

export function ProjectResultCard({
  project,
  keyword,
  visitor,
}: {
  project: ProjectResultDto;
  keyword: string;
  visitor: boolean;
}) {
  const { t } = useTranslation(['search', 'projects', 'network', 'vocab']);
  const names = useDisplayNames();
  const place = [project.city, project.countryCode && names.country(project.countryCode)]
    .filter(Boolean)
    .join(', ');
  const sectors = [project.primarySector, ...project.extraSectors]
    .map((code) => t(`vocab:sectors.${code}`))
    .join(', ');
  const details = [
    t(`vocab:projectTypes.${project.type}`),
    t(`vocab:projectStages.${project.stage}`),
    sectors,
    place,
  ].filter(Boolean);

  return (
    <li className="flex flex-col gap-2 rounded-lg border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="min-w-0 text-lg font-semibold break-words">
          <Link to={projectPath(project.id)} className="hover:underline">
            {project.title}
          </Link>
        </h2>
        {project.archived && <Badge variant="outline">{t('projects:status.archived')}</Badge>}
      </div>
      <p className="break-words">{project.summary}</p>
      <p className="text-sm break-words text-muted-foreground">{details.join(' · ')}</p>
      {!project.archived && project.supportNeeded.length > 0 && (
        <p className="text-sm break-words">
          <span className="text-muted-foreground">{t('projects:form.supportNeeded')}: </span>
          {project.supportNeeded.map((code) => t(`vocab:supportNeeded.${code}`)).join(', ')}
        </p>
      )}
      {project.snippet && (
        <p className="text-sm break-words">
          <span className="text-muted-foreground">{t(FIELD_LABEL[project.snippet.field])}: </span>
          <Marked text={project.snippet.text} keyword={keyword} />
        </p>
      )}
      {project.owner && (
        <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
          <Link to={profilePath(project.owner.id)} className="text-primary underline">
            {project.owner.displayName}
          </Link>
          {project.followersCount !== undefined && (
            <span>{t('network:followersCount', { count: project.followersCount })}</span>
          )}
        </p>
      )}
      {visitor && !project.archived && (
        <div>
          <Link to={ROUTES.signUp} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            {t('search:projects.signUp')}
          </Link>
        </div>
      )}
    </li>
  );
}
