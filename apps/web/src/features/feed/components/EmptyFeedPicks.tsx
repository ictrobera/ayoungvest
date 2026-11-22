import type { FeedPicksDto } from '@ayoungvest/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { usePicks } from '../hooks';

import { opportunityPath, projectPath, ROUTES } from '@/app/routes';
import { follow } from '@/features/network/api';
import { ConnectDialog } from '@/features/network/components/ConnectDialog';
import { PersonRow } from '@/features/network/components/PersonRow';
import { followProject } from '@/features/projects/api';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { Button } from '@/shared/ui/button';
import { showToast } from '@/shared/ui/toast';

// Picks for a new member (PP1.8-S18, NET-06, PRJ-14; D-355): people and projects that share their
// sectors or interests ("Active on AyoungVest" when they're filling in), and the projects
// featured by the AyoungVest team, with a link to how they're chosen. Hidden once the member
// follows 5 or more. Following one refreshes the picks and the feed. Opportunities (PP1.10-S07b):
// up to 3 open listings in their sectors, verified only unless they include unverified ones.

const USER = 'user';
const PROJECT = 'project';

type Project = FeedPicksDto['projects'][number] | FeedPicksDto['featured'][number];

function ProjectRow({ project, onFollow }: { project: Project; onFollow: () => void }) {
  const { t } = useTranslation(['feed', 'network']);
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-md border p-3">
      <div className="flex min-w-0 flex-1 flex-col">
        <Link to={projectPath(project.id)} className="font-medium break-words hover:underline">
          {project.title}
        </Link>
        <p className="text-sm text-muted-foreground">{project.summary}</p>
        {'fallback' in project && project.fallback && (
          <p className="text-sm text-muted-foreground">{t('feed:picks.active')}</p>
        )}
      </div>
      <Button type="button" variant="outline" onClick={onFollow}>
        {t('network:follow')}
      </Button>
    </li>
  );
}

export function EmptyFeedPicks() {
  const { t } = useTranslation(['feed', 'network', 'errors', 'common']);
  const picks = usePicks();
  const queryClient = useQueryClient();
  const [connecting, setConnecting] = useState<{ id: string; name: string } | null>(null);
  const followOne = useMutation({
    mutationFn: ({ kind, id }: { kind: 'user' | 'project'; id: string }) =>
      kind === 'user' ? follow(id) : followProject(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.feed.all() }),
    onError: (error) => {
      const { key, values } = errorMessage(error);
      void showToast((toast) => toast.error(t(key, values ?? {})));
    },
  });
  const data = picks.data;
  if (!data || data.hide) return null;
  const { members, featured, projects, opportunities } = data;
  if (members.length + featured.length + projects.length + opportunities.length === 0) return null;

  return (
    <section aria-labelledby="picks-title" className="flex flex-col gap-4 rounded-lg border p-4">
      <h2 id="picks-title" className="text-lg font-semibold">
        {t('feed:picks.title')}
      </h2>
      {members.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="font-medium">{t('feed:picks.people')}</h3>
          <ul className="flex flex-col gap-2">
            {members.map((m) => (
              <PersonRow
                key={m.id}
                member={m}
                detail={
                  m.fallback && (
                    <span className="text-sm text-muted-foreground">{t('feed:picks.active')}</span>
                  )
                }
              >
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setConnecting({ id: m.id, name: m.displayName })}
                >
                  {t('network:connect')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={followOne.isPending}
                  onClick={() => followOne.mutate({ kind: USER, id: m.id })}
                >
                  {t('network:follow')}
                </Button>
              </PersonRow>
            ))}
          </ul>
        </div>
      )}
      {featured.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="font-medium">{t('feed:picks.featured')}</h3>
          <Link
            to={ROUTES.featuredCriteria}
            className="inline-flex min-h-6 items-center self-start text-sm underline underline-offset-4"
          >
            {t('feed:picks.criteria')}
          </Link>
          <ul className="flex flex-col gap-2">
            {featured.map((p) => (
              <ProjectRow
                key={p.id}
                project={p}
                onFollow={() => followOne.mutate({ kind: PROJECT, id: p.id })}
              />
            ))}
          </ul>
        </div>
      )}
      {projects.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="font-medium">{t('feed:picks.projects')}</h3>
          <ul className="flex flex-col gap-2">
            {projects.map((p) => (
              <ProjectRow
                key={p.id}
                project={p}
                onFollow={() => followOne.mutate({ kind: PROJECT, id: p.id })}
              />
            ))}
          </ul>
        </div>
      )}
      {opportunities.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="font-medium">{t('common:nav.opportunities')}</h3>
          <ul className="flex flex-col gap-2">
            {opportunities.map((o) => (
              <li key={o.id} className="rounded-md border p-3">
                <Link
                  to={opportunityPath(o.id)}
                  className="font-medium break-words hover:underline"
                >
                  {o.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {connecting && (
        <ConnectDialog
          userId={connecting.id}
          name={connecting.name}
          onClose={() => setConnecting(null)}
        />
      )}
    </section>
  );
}
