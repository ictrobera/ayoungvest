import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { profilePath } from '@/features/profile/resolve-param';
import { cn } from '@/shared/lib/cn';

// A person's name linking to their profile, or "Former member" without a link once their account
// is deleted (PP1.12-S02c2, D-529): kept updates, placeholder comments, archived projects.

type Person = { id: string; displayName: string; former?: boolean };

/** The name to show (also for initials, titles and labels). */
export const personName = (person: Person, t: TFunction): string =>
  person.former ? t('common:person.formerMember') : person.displayName;

export function PersonLink({
  person,
  className,
  id,
}: {
  person: Person;
  className?: string;
  id?: string;
}) {
  const { t } = useTranslation('common');
  if (person.former) {
    return (
      <span id={id} className={cn(className, 'text-inherit no-underline hover:no-underline')}>
        {personName(person, t)}
      </span>
    );
  }
  return (
    <Link id={id} to={profilePath(person.id)} className={className}>
      {person.displayName}
    </Link>
  );
}
