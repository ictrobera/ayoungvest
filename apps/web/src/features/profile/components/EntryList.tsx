import type { Profile } from '@ayoungvest/shared';
import { useTranslation } from 'react-i18next';

import { ProfileSection } from './AboutSection';

import { useDisplayNames } from '@/shared/hooks/useDisplayNames';
import { useFormat } from '@/shared/lib/useFormat';

// Experience, education and training, research and publications (PP1.3-S11, PRF-02), read mode;
// S13 adds editing. Months show in the viewer's calendar (A-10). Empty lists are left out.

type Item = {
  id: string;
  title: string;
  subtitle: string | null;
  when: string;
  text: string | null;
};

function Entries({ title, items }: { title: string; items: Item[] }) {
  if (items.length === 0) return null;
  return (
    <ProfileSection title={title}>
      <ol className="flex flex-col gap-4">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col gap-0.5">
            <h3 className="font-medium">{item.title}</h3>
            {item.subtitle && <p className="text-sm">{item.subtitle}</p>}
            {item.when && <p className="text-sm text-muted-foreground">{item.when}</p>}
            {item.text && <p className="mt-1 text-sm whitespace-pre-line">{item.text}</p>}
          </li>
        ))}
      </ol>
    </ProfileSection>
  );
}

export function EntryLists({ profile }: { profile: Profile }) {
  const { t } = useTranslation(['profile']);
  const { formatMonth } = useFormat();
  const names = useDisplayNames();
  const range = (start: string | null, end: string | null, current = false) => {
    const from = start ? formatMonth(start) : '';
    const to = current ? t('profile:page.present') : end ? formatMonth(end) : '';
    return from && to ? t('profile:page.dateRange', { start: from, end: to }) : from || to;
  };
  const join = (...parts: (string | null)[]) => parts.filter(Boolean).join(' · ') || null;

  return (
    <>
      <Entries
        title={t('profile:page.experience')}
        items={profile.experiences.map((e) => ({
          id: e.id,
          title: e.title,
          subtitle: join(e.organization, e.countryCode && names.country(e.countryCode)),
          when: range(e.startDate, e.endDate, e.isCurrent),
          text: e.description,
        }))}
      />
      <Entries
        title={t('profile:page.education')}
        items={profile.educations.map((e) => ({
          id: e.id,
          title: join(e.qualification, e.field)!,
          subtitle: join(e.institution, e.kind === 'training' ? t('profile:page.training') : null),
          when: range(e.startDate, e.endDate),
          text: e.description,
        }))}
      />
      <Entries
        title={t('profile:page.publications')}
        items={profile.publications.map((p) => ({
          id: p.id,
          title: p.title,
          subtitle: join(p.venue, p.year === null ? null : String(p.year)),
          when: '',
          text: p.description,
        }))}
      />
    </>
  );
}
