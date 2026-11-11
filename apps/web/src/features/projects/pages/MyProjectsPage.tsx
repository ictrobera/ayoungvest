import type { MyProjectDto } from '@ayoungvest/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';

import { restoreProject } from '../api';
import { useLifecycle, useMyProjects } from '../hooks';

import { projectEditPath, ROUTES } from '@/app/routes';
import { errorMessage } from '@/shared/api/error-messages';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';
import { Badge } from '@/shared/ui/badge';
import { Button, buttonVariants } from '@/shared/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';
import { showToast } from '@/shared/ui/toast';

// My projects (PP1.6-S14, PRJ-01, D-i, A-11 → /projects/mine): drafts, published, archived and
// deleted projects of the member's team. Deleted ones show the days left and "Restore" until the
// window ends; after it the server answers RESTORE_EXPIRED and the message shows here.

const TABS = ['drafts', 'published', 'archived', 'deleted'] as const;
type Tab = (typeof TABS)[number];
const DAY_MS = 86_400_000;
const inTab = (tab: Tab) => (p: MyProjectDto) =>
  tab === 'deleted'
    ? p.deleted
    : !p.deleted &&
      p.status === { drafts: 'draft', published: 'published', archived: 'archived' }[tab];

function Row({ project }: { project: MyProjectDto }) {
  const { t } = useTranslation(['projects']);
  const { formatRelative } = useFormat();
  const [problem, setProblem] = useState<string | null>(null);
  const restore = useLifecycle(project.id, () => restoreProject(project.id));
  // Taken once when the row appears; days are counted from it.
  const [now] = useState(() => Date.now());
  const daysLeft = project.restoreUntil
    ? Math.max(0, Math.ceil((new Date(project.restoreUntil).getTime() - now) / DAY_MS))
    : 0;
  const onRestore = async () => {
    setProblem(null);
    try {
      await restore.mutateAsync(undefined);
      showToast((toast) => toast.success(t('projects:lifecycle.restored')));
    } catch (error) {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    }
  };
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-md border p-3">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {project.deleted ? (
          <span className="truncate font-medium">{project.title}</span>
        ) : (
          <Link to={projectEditPath(project.id)} className="truncate font-medium hover:underline">
            {project.title}
          </Link>
        )}
        <span className="text-sm text-muted-foreground">
          {project.deleted
            ? t('projects:mine.daysLeft', { count: daysLeft })
            : t('projects:mine.updated', { when: formatRelative(new Date(project.updatedAt)) })}
        </span>
        <div role="alert" className="text-sm text-destructive empty:hidden">
          {problem}
        </div>
      </div>
      {!project.deleted && project.status === 'published' && (
        <Badge variant="outline">{t(`projects:visibility.${project.visibility}.label`)}</Badge>
      )}
      {project.deleted && (
        <Button size="sm" disabled={restore.isPending} onClick={() => void onRestore()}>
          {t('projects:lifecycle.restore')}
        </Button>
      )}
    </li>
  );
}

export function MyProjectsPage() {
  const { t } = useTranslation(['projects', 'common']);
  const projects = useMyProjects();
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.find((name) => name === params.get('tab')) ?? 'drafts';
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4 py-6">
      <PageMeta title={t('projects:mine.title')} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t('projects:mine.title')}</h1>
        <Link to={ROUTES.newProject} className={buttonVariants({ variant: 'outline' })}>
          {t('common:nav.postProject')}
        </Link>
      </div>
      <Tabs value={tab} onValueChange={(next) => setParams({ tab: next }, { replace: true })}>
        <TabsList>
          {TABS.map((name) => (
            <TabsTrigger key={name} value={name}>
              {t(`projects:mine.tabs.${name}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        {TABS.map((name) => (
          <TabsContent key={name} value={name} className="mt-4">
            <QueryBoundary
              query={projects}
              isEmpty={(rows) => !rows.some(inTab(name))}
              empty={{
                title: t(`projects:mine.empty.${name}.title`),
                description: t(`projects:mine.empty.${name}.text`),
              }}
            >
              {(rows) => (
                <ul className="flex flex-col gap-2">
                  {rows.filter(inTab(name)).map((project) => (
                    <Row key={project.id} project={project} />
                  ))}
                </ul>
              )}
            </QueryBoundary>
          </TabsContent>
        ))}
      </Tabs>
    </section>
  );
}
