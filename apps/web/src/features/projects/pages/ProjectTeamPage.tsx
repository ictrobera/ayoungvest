import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';

import { useProjectView } from '../hooks';
import { AcceptingToggle } from '../team/AcceptingToggle';
import { InvitationsPanel } from '../team/InvitationsPanel';
import { JoinRequestsPanel } from '../team/JoinRequestsPanel';
import { MembersPanel } from '../team/MembersPanel';

import { isApiError } from '@/shared/api/api-error';
import { NotFoundPage } from '@/shared/components/NotFoundPage';
import { PageMeta } from '@/shared/components/PageMeta';
import type { SkeletonVariant } from '@/shared/components/states/LoadingSkeleton';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';

// /projects/:id/team (PP1.7-S08, S09): the team's page. Every teammate sees Members (and may leave
// there; the owner offers ownership there, S10); owners and admins also get Invitations (S10) and
// Join requests with the accepting switch (S08). Anyone not on the team: not found (the server decides; this only hides, C-1).

const TABS = ['members', 'invitations', 'requests'] as const;
const MANAGER_TABS: readonly Tab[] = ['invitations', 'requests'];
const DETAIL: SkeletonVariant = 'detail';
type Tab = (typeof TABS)[number];

export function ProjectTeamPage() {
  const { t } = useTranslation(['projects']);
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const asked: Tab = TABS.find((name) => name === params.get('tab')) ?? 'members';
  const project = useProjectView(id);
  if (isApiError(project.error)) return <NotFoundPage />;
  const data = project.data;
  const full = data?.access === 'full' ? data : null;
  const me = full?.myPermission;
  const manager = me === 'owner' || me === 'admin';
  if (data && !me) return <NotFoundPage />;
  const tabs = TABS.filter((name) => manager || !MANAGER_TABS.includes(name));
  const tab = tabs.includes(asked) ? asked : 'members';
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
                {tabs.map((name) => (
                  <TabsTrigger key={name} value={name}>
                    {t(`projects:team.tabs.${name}`)}
                  </TabsTrigger>
                ))}
              </TabsList>
              <TabsContent value={TABS[0]} className="mt-4">
                {me && <MembersPanel projectId={loaded.id} projectTitle={loaded.title} me={me} />}
              </TabsContent>
              <TabsContent value={TABS[1]} className="mt-4">
                {me && (
                  <InvitationsPanel
                    projectId={loaded.id}
                    me={me}
                    invitedOnly={loaded.access === 'full' && loaded.visibility === 'invited'}
                  />
                )}
              </TabsContent>
              <TabsContent value={TABS[2]} className="mt-4 flex flex-col gap-6">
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
