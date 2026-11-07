import type { Profile } from '@ayoungvest/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useDisplayNames } from '@/shared/hooks/useDisplayNames';
import { Badge } from '@/shared/ui/badge';

// About (PP1.3-S11, PRF-01): bio, languages, skills, the tag kinds and links. Empty parts are left
// out rather than shown blank (A-8).

/** A titled block of a profile; also used for the entry lists. */
export function ProfileSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Chips({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li key={item}>
          <Badge variant="secondary">{item}</Badge>
        </li>
      ))}
    </ul>
  );
}

const TAG_KINDS = [
  ['role', 'roles'],
  ['interest', 'sectors'],
  ['sector', 'sectors'],
  ['lookingFor', 'lookingFor'],
  ['canHelpWith', 'canHelpWith'],
] as const;

export function AboutSection({ profile }: { profile: Profile }) {
  const { t } = useTranslation(['profile', 'vocab']);
  const names = useDisplayNames();
  const languages = profile.languages.map(({ code, proficiency }) =>
    proficiency
      ? t('profile:page.languageLevel', {
          name: names.language(code),
          level: t(`vocab:proficiency.${proficiency}`),
        })
      : names.language(code),
  );
  return (
    <div className="flex flex-col gap-8">
      {profile.bio && (
        <ProfileSection title={t('profile:page.about')}>
          <p className="whitespace-pre-line">{profile.bio}</p>
        </ProfileSection>
      )}
      {TAG_KINDS.map(
        ([kind, vocab]) =>
          profile.tags[kind].length > 0 && (
            <ProfileSection key={kind} title={t(`profile:page.tags.${kind}`)}>
              <Chips items={profile.tags[kind].map((code) => t(`vocab:${vocab}.${code}`))} />
            </ProfileSection>
          ),
      )}
      {profile.skills.length > 0 && (
        <ProfileSection title={t('profile:page.skills')}>
          <Chips items={profile.skills} />
        </ProfileSection>
      )}
      {languages.length > 0 && (
        <ProfileSection title={t('profile:page.languages')}>
          <Chips items={languages} />
        </ProfileSection>
      )}
      {profile.links.length > 0 && (
        <ProfileSection title={t('profile:page.links')}>
          <ul className="flex flex-col gap-1">
            {profile.links.map((link) => (
              <li key={link.url}>
                <a
                  href={link.url}
                  rel="noopener noreferrer nofollow ugc"
                  target="_blank"
                  className="text-primary underline-offset-4 hover:underline"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </ProfileSection>
      )}
    </div>
  );
}
