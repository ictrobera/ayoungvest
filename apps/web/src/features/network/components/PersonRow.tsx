import type { MemberSummaryDto } from '@ayoungvest/shared';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { profilePath } from '@/features/profile/resolve-param';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar';

// One person in a network list (PP1.5-S07): photo, name (linking to the profile), an optional
// line under it, and the row's actions. On phones the actions go under the name.

export function PersonRow({
  member,
  detail,
  children,
}: {
  member: MemberSummaryDto;
  detail?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-md border p-3">
      <Avatar className="size-11 shrink-0">
        {member.avatarUrl && <AvatarImage src={member.avatarUrl} alt="" />}
        <AvatarFallback aria-hidden>{member.displayName.charAt(0).toUpperCase()}</AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-1 flex-col">
        <Link to={profilePath(member.id)} className="font-medium break-words hover:underline">
          {member.displayName}
        </Link>
        {detail}
      </div>
      {children && <div className="flex w-full flex-wrap gap-2 sm:w-auto">{children}</div>}
    </li>
  );
}
