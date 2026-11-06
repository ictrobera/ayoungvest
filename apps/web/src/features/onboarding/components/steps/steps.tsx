import type { Profile, ProfilePatchInput } from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import { LANGUAGE_PROFICIENCY, ROLES } from '@ayoungvest/shared/vocab';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { CountrySelect } from '@/shared/components/CountrySelect';
import { LanguagePicker, type SpokenLanguage } from '@/shared/components/LanguagePicker';
import { SkillAutocomplete } from '@/shared/components/SkillAutocomplete';
import { TagPicker } from '@/shared/components/TagPicker';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

// Onboarding steps (PP1.3-S09, ACC-07, D-261): each one reads its draft from the profile, turns
// it into the PATCH /me/profile body for its own fields only, and renders its inputs. S10 adds
// steps 5–8 (interests, sectors, goals, visibility).

const p = limits.profile;

export type Step<D> = {
  id: string;
  titleKey: string;
  fromProfile: (profile: Profile) => D;
  toPatch: (draft: D) => ProfilePatchInput;
  render: (draft: D, setDraft: (draft: D) => void) => ReactNode;
};

/** Keeps each step's own draft type while the list holds them together. */
const step = <D,>(definition: Step<D>) => definition as unknown as Step<unknown>;

function RolesInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const { t } = useTranslation(['onboarding', 'vocab']);
  return (
    <TagPicker
      legend={t('onboarding:steps.roles.legend')}
      options={ROLES}
      label={(code) => t(`vocab:roles.${code}`)}
      value={value}
      onChange={onChange}
      max={p.tagsPerKindMax}
    />
  );
}

type Location = { countryCode: string | null; city: string };

function LocationInput({ value, onChange }: { value: Location; onChange: (v: Location) => void }) {
  const { t } = useTranslation(['onboarding']);
  return (
    <div className="flex max-w-sm flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="onboarding-country">{t('onboarding:steps.location.country')}</Label>
        <CountrySelect
          id="onboarding-country"
          value={value.countryCode}
          onChange={(countryCode) => onChange({ ...value, countryCode })}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="onboarding-city">{t('onboarding:steps.location.city')}</Label>
        <Input
          id="onboarding-city"
          value={value.city}
          maxLength={p.cityMax}
          autoComplete="address-level2"
          onChange={(event) => onChange({ ...value, city: event.target.value })}
        />
      </div>
    </div>
  );
}

function LanguagesInput(props: {
  value: SpokenLanguage[];
  onChange: (v: SpokenLanguage[]) => void;
}) {
  const { t } = useTranslation(['onboarding']);
  return (
    <LanguagePicker
      legend={t('onboarding:steps.languages.legend')}
      max={p.languagesMax}
      {...props}
    />
  );
}

function SkillsInput(props: { value: string[]; onChange: (v: string[]) => void }) {
  const { t } = useTranslation(['onboarding']);
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="onboarding-skills">{t('onboarding:steps.skills.label')}</Label>
      <SkillAutocomplete id="onboarding-skills" max={p.skills.max} {...props} />
    </div>
  );
}

export const STEPS: readonly Step<unknown>[] = [
  step<string[]>({
    id: 'roles',
    titleKey: 'onboarding:steps.roles.title',
    fromProfile: (profile) => profile.tags.role,
    toPatch: (role) => ({ tags: { role } }),
    render: (value, onChange) => <RolesInput value={value} onChange={onChange} />,
  }),
  step<Location>({
    id: 'location',
    titleKey: 'onboarding:steps.location.title',
    fromProfile: (profile) => ({ countryCode: profile.countryCode, city: profile.city ?? '' }),
    toPatch: ({ countryCode, city }) => ({ countryCode, city }),
    render: (value, onChange) => <LocationInput value={value} onChange={onChange} />,
  }),
  step<SpokenLanguage[]>({
    id: 'languages',
    titleKey: 'onboarding:steps.languages.title',
    // Stored values were checked on save; anything unknown shows as "not set".
    fromProfile: (profile) =>
      profile.languages.map(({ code, proficiency }) => ({
        code,
        proficiency: LANGUAGE_PROFICIENCY.find((level) => level === proficiency) ?? null,
      })),
    toPatch: (languages) => ({ languages }),
    render: (value, onChange) => <LanguagesInput value={value} onChange={onChange} />,
  }),
  step<string[]>({
    id: 'skills',
    titleKey: 'onboarding:steps.skills.title',
    fromProfile: (profile) => profile.skills,
    toPatch: (skills) => ({ skills }),
    render: (value, onChange) => <SkillsInput value={value} onChange={onChange} />,
  }),
];
