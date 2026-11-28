import type { ProjectDto } from '@ayoungvest/shared';
import { useQueryClient } from '@tanstack/react-query';
import { LockIcon } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router';

import { followProject, unfollowProject } from '../api';
import { DocumentList, MediaGallery } from '../components/ProjectMedia';
import { ProjectSummaryCard } from '../components/ProjectSummaryCard';
import { useProjectView } from '../hooks';
import { JoinButton } from '../team/JoinButton';
import { TeamSection } from '../team/TeamSection';

import { projectEditPath, projectTeamPath } from '@/app/routes';
import { VerifyEmailPrompt } from '@/features/auth/components/VerifyEmailPrompt';
import { signInPath } from '@/features/auth/next-path';
import { useSession } from '@/features/auth/useSession';
import { ProgressLog } from '@/features/feed/components/ProgressLog';
import { ModerationNotice } from '@/features/reports/components/ModerationNotice';
import { ReportMenu } from '@/features/reports/components/ReportMenu';
import { isApiError } from '@/shared/api/api-error';
import { keys } from '@/shared/api/keys';
import { NotFoundPage } from '@/shared/components/NotFoundPage';
import { PageMeta } from '@/shared/components/PageMeta';
import type { SkeletonVariant } from '@/shared/components/states/LoadingSkeleton';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { Button, buttonVariants } from '@/shared/ui/button';

// /projects/:id (PP1.6-S15, PRJ-03, PRJ-04, PRJ-06, NET-04, SRS scenario): each viewer sees exactly
// what the server gives them. Visitors get the summary of a Public summary project, and one
// identical "Sign in to view this project" for everything else, unknown links included; a member
// without access sees "This project is private" with nothing about it; unknown or deleted → not
// found. Only a published Public summary project may be indexed. P1.7: "Request to join" for
// members, the team section and the team page link; P1.8: the progress log
// (updates) for readers with the full project, once it is published.

/** The reportable type of a project (PP1.11-S07a). */
const PROJECT = 'project';

const DETAIL: SkeletonVariant = 'detail';
const NOTICE = 'notice';
const DETAILS = ['problem', 'solution', 'targetUsers', 'evidence'] as const;

function useNoIndex(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const tag = document.createElement('meta');
    tag.name = 'robots';
    tag.content = 'noindex';
    document.head.append(tag);
    return () => tag.remove();
  }, [active]);
}

function Notice({
  title,
  text,
  action,
}: {
  title: string;
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <section className="mx-auto flex max-w-md flex-col items-center gap-2 px-4 py-12 text-center">
      <PageMeta title={title} />
      <LockIcon aria-hidden className="mb-2 size-10 text-muted-foreground" />
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-sm text-muted-foreground">{text}</p>
      {action}
    </section>
  );
}

function FollowButton({ project }: { project: ProjectDto }) {
  const { t } = useTranslation(['network']);
  const queryClient = useQueryClient();
  const following = project.following === true;
  const toggle = async () => {
    await (following ? unfollowProject(project.id) : followProject(project.id));
    await queryClient.invalidateQueries({ queryKey: keys.projects.detail(project.id) });
  };
  return (
    <VerifyEmailPrompt>
      <Button
        variant="outline"
        aria-pressed={following}
        aria-label={following ? t('network:unfollow', { name: project.title }) : undefined}
        onClick={() => void toggle()}
      >
        {t(following ? 'network:following' : 'network:follow')}
      </Button>
    </VerifyEmailPrompt>
  );
}

function FullProject({ project }: { project: ProjectDto }) {
  const { t } = useTranslation(['projects', 'vocab', 'profile']);
  const team = project.myPermission !== undefined;
  const media = [...project.media].sort((a, b) => a.position - b.position);
  return (
    <>
      {project.moderation && <ModerationNotice notice={project.moderation} />}
      <ProjectSummaryCard
        project={project}
        actions={
          team ? (
            <div className="flex flex-wrap gap-2">
              {project.sectionVersions && (
                <Link
                  to={projectEditPath(project.id)}
                  className={buttonVariants({ variant: 'outline' })}
                >
                  {t('projects:edit.title')}
                </Link>
              )}
              {team && (
                <Link
                  to={projectTeamPath(project.id)}
                  className={buttonVariants({ variant: 'outline' })}
                >
                  {t('projects:team.heading')}
                </Link>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-start gap-2">
              <FollowButton project={project} />
              {project.status === 'published' && (
                <JoinButton projectId={project.id} name={project.title} />
              )}
              <ReportMenu targetType={PROJECT} targetId={project.id} />
            </div>
          )
        }
      />
      {!team && project.status === 'published' && (
        <JoinButton projectId={project.id} name={project.title} part={NOTICE} />
      )}
      {DETAILS.filter((field) => project[field]).map((field) => (
        <section key={field} className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">{t(`projects:form.${field}`)}</h2>
          <p className="break-words whitespace-pre-wrap">{project[field]}</p>
        </section>
      ))}
      {project.impactTags.length > 0 && (
        <section className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">{t('projects:page.impact')}</h2>
          <p>{project.impactTags.map((code) => t(`vocab:impactTags.${code}`)).join(', ')}</p>
        </section>
      )}
      {project.skills.length > 0 && (
        <section className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">{t('projects:form.skills')}</h2>
          <p>{project.skills.join(', ')}</p>
        </section>
      )}
      {project.links.length > 0 && (
        <section className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">{t('profile:page.links')}</h2>
          <ul className="flex flex-col gap-1">
            {project.links.map((link) => (
              <li key={link.url}>
                <a
                  href={link.url}
                  rel="noopener noreferrer nofollow ugc"
                  target="_blank"
                  className="text-primary underline"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <TeamSection projectId={project.id} />
      {project.status !== 'draft' && <ProgressLog project={project} />}
      <MediaGallery projectId={project.id} images={media.filter((m) => m.kind === 'image')} />
      <DocumentList projectId={project.id} documents={media.filter((m) => m.kind === 'document')} />
    </>
  );
}

export function ProjectPage() {
  const { t } = useTranslation(['projects', 'auth']);
  const { id = '' } = useParams();
  const { pathname } = useLocation();
  const session = useSession();
  const viewer = session.data?.user ?? null;
  const project = useProjectView(id);
  const { data, error } = project;
  const indexable =
    data !== undefined &&
    data.access !== 'removed' && // a removed project is never indexed (PP1.11-S10b)
    data.status !== 'draft' &&
    (data.access === 'summary' || data.visibility === 'public_summary');
  useNoIndex(!indexable);

  if (session.isPending) return null;
  if (isApiError(error) && (error.status === 404 || error.status === 403)) {
    if (!viewer) {
      return (
        <Notice
          title={t('projects:page.signInTitle')}
          text={t('projects:page.signInText')}
          action={
            <Link to={signInPath(pathname)} className={buttonVariants({ className: 'mt-4' })}>
              {t('auth:signIn.submit')}
            </Link>
          }
        />
      );
    }
    if (error.code === 'PROJECT_PRIVATE') {
      return (
        <Notice title={t('projects:page.privateTitle')} text={t('projects:page.privateText')} />
      );
    }
    return <NotFoundPage />;
  }
  return (
    <article className="mx-auto flex w-full max-w-3xl flex-col gap-6 py-6">
      <QueryBoundary query={project} skeleton={DETAIL}>
        {(loaded) => (
          <>
            <PageMeta title={loaded.title} />
            {loaded.access === 'removed' ? (
              <>
                <h1 className="text-2xl font-semibold tracking-tight break-words">
                  {loaded.title}
                </h1>
                <ModerationNotice notice={loaded.moderation} />
              </>
            ) : loaded.access === 'full' ? (
              <FullProject project={loaded} />
            ) : (
              <>
                <ProjectSummaryCard project={loaded} />
                <div className="flex flex-col items-start gap-2 rounded-md border p-4">
                  <p className="text-sm">{t('projects:page.summaryOnly')}</p>
                  <Link to={signInPath(pathname)} className={buttonVariants()}>
                    {t('auth:signIn.submit')}
                  </Link>
                </div>
              </>
            )}
          </>
        )}
      </QueryBoundary>
    </article>
  );
}
