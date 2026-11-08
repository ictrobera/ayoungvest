import type { Profile } from '@ayoungvest/shared';
import { MapPinIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useDisplayNames } from '@/shared/hooks/useDisplayNames';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar';

// The top of a profile (PP1.3-S11, PRF-01): photo, name, headline, status line and location.

/** Up to two initials for the photo placeholder. */
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');

/** The photo, or initials without one (also on the edit page, S15). */
export function ProfilePhoto({ profile }: { profile: Profile }) {
  const { t } = useTranslation(['profile']);
  return (
    <Avatar className="size-24 text-2xl">
      {profile.avatarUrl && (
        <AvatarImage
          src={profile.avatarUrl}
          alt={t('profile:page.photo', { name: profile.displayName })}
        />
      )}
      <AvatarFallback aria-hidden>{initials(profile.displayName)}</AvatarFallback>
    </Avatar>
  );
}

export function ProfileHeader({
  profile,
  actions,
  details,
}: {
  profile: Profile;
  actions?: ReactNode;
  /** Under the location: counts and mutual connections (PP1.5-S06). */
  details?: ReactNode;
}) {
  const { t } = useTranslation(['profile']);
  const names = useDisplayNames();
  const country = profile.countryCode ? names.country(profile.countryCode) : null;
  const location =
    profile.city && country
      ? t('profile:page.location', { city: profile.city, country })
      : (profile.city ?? country);
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-start">
      <ProfilePhoto profile={profile} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight break-words">{profile.displayName}</h1>
        {profile.headline && <p className="text-lg text-foreground/90">{profile.headline}</p>}
        {profile.statusLine && (
          <p className="text-sm text-muted-foreground">{profile.statusLine}</p>
        )}
        {location && (
          <p className="flex items-center gap-1 text-sm text-muted-foreground">
            <MapPinIcon aria-hidden className="size-4" />
            {location}
          </p>
        )}
        {details}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </header>
  );
}
