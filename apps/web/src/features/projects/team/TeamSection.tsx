import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { listMembers } from './api';

import { profilePath } from '@/features/profile/resolve-param';
import { keys } from '@/shared/api/keys';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar';

// The team on the project page (PP1.7-S11, PRJ-11, D-d): everyone with their permission and role.
// A teammate in a block with the viewer is "A team member" (or "The project owner"), no link.

export function TeamSection({ projectId }: { projectId: string }) {
  const { t } = useTranslation(['projects']);
  const query = useQuery({
    queryKey: keys.projects.members(projectId),
    queryFn: () => listMembers(projectId),
  });
  const members = query.data;
  if (!members || members.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{t('projects:team.heading')}</h2>
      <ul className="grid gap-2 sm:grid-cols-2">
        {members.map((m, index) => {
          const name =
            m.person?.displayName ?? t(`projects:members.${m.shownAs as 'a_team_member'}`);
          return (
            <li
              key={m.person?.id ?? `hidden-${index}`}
              className="flex items-center gap-3 rounded-md border p-2"
            >
              <Avatar className="size-9">
                {m.person?.avatarUrl && <AvatarImage src={m.person.avatarUrl} alt="" />}
                <AvatarFallback aria-hidden>{name.charAt(0).toUpperCase()}</AvatarFallback>
              </Avatar>
              <div className="flex min-w-0 flex-col">
                {m.person ? (
                  <Link
                    to={profilePath(m.person.id)}
                    className="truncate font-medium hover:underline"
                  >
                    {name}
                  </Link>
                ) : (
                  <span className="truncate font-medium">{name}</span>
                )}
                <span className="truncate text-sm text-muted-foreground">
                  {m.roleTitle
                    ? `${t(`projects:permissions.${m.permission}`)} · ${m.roleTitle}`
                    : t(`projects:permissions.${m.permission}`)}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
