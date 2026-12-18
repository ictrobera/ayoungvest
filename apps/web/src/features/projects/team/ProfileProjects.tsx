import type { ProfileProjectDto } from '@ayoungvest/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PlusIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { profileProjects, setHiddenOnProfile } from './api';

import { ROUTES } from '@/app/routes';
import { keys } from '@/shared/api/keys';
import type { SkeletonVariant } from '@/shared/components/states/LoadingSkeleton';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { Badge } from '@/shared/ui/badge';
import { buttonVariants } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';
import { Switch } from '@/shared/ui/switch';

// Projects on a profile (PP1.7-S11, PRF-03, PRJ-11, D-i): those the viewer may see, with the
// member's permission, role and contribution, and "Archived" where it applies. On their own
// profile the member also sees projects they hid, marked, and switches "Show on my profile".
// Their own empty list offers a labelled "Post a project": on a phone the only other way is the
// unlabelled "+" (UX-F3, usability pre-check P-4, D-643).

const LIST: SkeletonVariant = 'list';

function ProjectItem({
  item,
  own,
  userId,
}: {
  item: ProfileProjectDto;
  own: boolean;
  userId: string;
}) {
  const { t } = useTranslation(['projects']);
  const queryClient = useQueryClient();
  const id = `show-${item.project.id}`;
  const toggle = async (shown: boolean) => {
    await setHiddenOnProfile(item.project.id, !shown);
    await queryClient.invalidateQueries({ queryKey: keys.projects.ofProfile(userId) });
  };
  return (
    <li className="flex flex-col gap-1 rounded-md border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Link to={`/projects/${item.project.id}`} className="font-medium hover:underline">
          {item.project.title}
        </Link>
        <Badge variant="secondary">{t(`projects:permissions.${item.permission}`)}</Badge>
        {item.archived && <Badge variant="outline">{t('projects:status.archived')}</Badge>}
        {own && item.hiddenOnProfile && (
          <span className="text-xs text-muted-foreground">{t('projects:profile.hidden')}</span>
        )}
      </div>
      <p className="text-sm text-muted-foreground">{item.project.summary}</p>
      {item.roleTitle && <p className="text-sm">{item.roleTitle}</p>}
      {item.contribution && (
        <p className="text-sm break-words whitespace-pre-wrap">{item.contribution}</p>
      )}
      {own && (
        <div className="flex items-center gap-2 pt-1">
          <Switch id={id} checked={!item.hiddenOnProfile} onCheckedChange={(v) => void toggle(v)} />
          <Label htmlFor={id} className="text-sm font-normal">
            {t('projects:profile.show')}
          </Label>
        </div>
      )}
    </li>
  );
}

export function ProfileProjects({ userId, own }: { userId: string; own: boolean }) {
  const { t } = useTranslation(['projects', 'common']);
  const query = useQuery({
    queryKey: keys.projects.ofProfile(userId),
    queryFn: () => profileProjects(userId),
  });
  return (
    <QueryBoundary query={query} skeleton={LIST}>
      {(items) =>
        items.length === 0 ? (
          own ? (
            <div className="flex flex-col items-start gap-3">
              <p className="text-sm text-muted-foreground">{t('projects:profile.emptyOwn')}</p>
              <Link to={ROUTES.newProject} className={buttonVariants()}>
                <PlusIcon />
                {t('common:nav.postProject')}
              </Link>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t('projects:profile.empty')}</p>
          )
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((item) => (
              <ProjectItem key={item.project.id} item={item} own={own} userId={userId} />
            ))}
          </ul>
        )
      }
    </QueryBoundary>
  );
}
