import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';

import { useProjectView } from '../hooks';
import { AcceptingToggle } from '../team/AcceptingToggle';
import { JoinRequestsPanel } from '../team/JoinRequestsPanel';

import { isApiError } from '@/shared/api/api-error';
import { NotFoundPage } from '@/shared/components/NotFoundPage';
import { PageMeta } from '@/shared/components/PageMeta';
import type { SkeletonVariant } from '@/shared/components/states/LoadingSkeleton';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';

// /projects/:id/team (PP1.7-S08): the team's page for owners and admins. S08 adds join requests
// and the accepting switch; members and invitations follow in S09. Everyone else: not found (the
// server decides; this only hides, C-1).

const TABS = ['requests'] as const;
const DETAIL: SkeletonVariant = 'detail';
type Tab = (typeof TABS)[number];

export function ProjectTeamPage() {
  const { t } = useTranslation(['projects']);
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.find((name) => name === params.get('tab')) ?? 'requests';
  const project = useProjectView(id);
  if (isApiError(project.error)) return <NotFoundPage />;
  const data = project.data;
  const full = data?.access === 'full' ? data : null;
  const manager = full?.myPermission === 'owner' || full?.myPermission === 'admin';
  if (data && !manager) return <NotFoundPage />;
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4 py-6">
      <QueryBoundary query={project} skeleton={DETAIL}>
        {(loaded) => (
          <>
            <PageMeta title={t('projects:team.title', { name: loaded.title })} />
            <Link to={`/projects/${loaded.id}`} className="text-sm text-primary underline">
              {loaded.title}
            </Link>
            <h1 className="text-2xl font-semibold tracking-tight">{t('projects:team.heading')}</h1>
            <Tabs value={tab} onValueChange={(next) => setParams({ tab: next }, { replace: true })}>
              <TabsList>
                {TABS.map((name) => (
                  <TabsTrigger key={name} value={name}>
                    {t(`projects:team.tabs.${name}`)}
                  </TabsTrigger>
                ))}
              </TabsList>
              <TabsContent value={TABS[0]} className="mt-4 flex flex-col gap-6">
                <AcceptingToggle
                  projectId={loaded.id}
                  accepting={loaded.access === 'full' && loaded.acceptingJoinRequests}
                />
                <JoinRequestsPanel projectId={loaded.id} />
              </TabsContent>
            </Tabs>
          </>
        )}
      </QueryBoundary>
    </section>
  );
}
