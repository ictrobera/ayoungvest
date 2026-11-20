import type { PersonResultDto } from '@ayoungvest/shared';
import { useTranslation } from 'react-i18next';

import { PersonRow } from '@/features/network/components/PersonRow';
import { useDisplayNames } from '@/shared/hooks/useDisplayNames';
import { Badge } from '@/shared/ui/badge';

// One person in people search (PP1.9-S07, NET-09; D-394): photo, name (opens the profile, where
// Connect and Follow are), headline, place, languages with levels, the searched skills they have,
// and "Connected" for connections.

export function PersonResultCard({ person }: { person: PersonResultDto }) {
  const { t } = useTranslation(['search', 'network', 'profile', 'vocab']);
  const names = useDisplayNames();
  const place = [person.city, person.countryCode && names.country(person.countryCode)]
    .filter(Boolean)
    .join(', ');
  const languages = person.languages
    .map(({ code, proficiency }) =>
      proficiency
        ? t('profile:page.languageLevel', {
            name: names.language(code),
            level: t(`vocab:proficiency.${proficiency}`),
          })
        : names.language(code),
    )
    .join(', ');
  return (
    <PersonRow
      member={{ id: person.userId, displayName: person.displayName, avatarUrl: person.avatarUrl }}
      detail={
        <div className="flex flex-col gap-0.5 text-sm text-muted-foreground">
          {person.headline && <p className="break-words text-foreground">{person.headline}</p>}
          {place && <p>{place}</p>}
          {languages && <p>{languages}</p>}
          {person.matchedSkills.length > 0 && (
            <p>{t('search:people.matchedSkills', { skills: person.matchedSkills.join(', ') })}</p>
          )}
        </div>
      }
    >
      {person.connected && <Badge variant="secondary">{t('network:connected')}</Badge>}
    </PersonRow>
  );
}
