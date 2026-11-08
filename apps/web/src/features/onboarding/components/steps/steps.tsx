import type { Profile, ProfilePatchInput } from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import {
  CAN_HELP_WITH,
  LANGUAGE_PROFICIENCY,
  LOOKING_FOR,
  ROLES,
  SECTORS,
} from '@ayoungvest/shared/vocab';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { CountrySelect } from '@/shared/components/CountrySelect';
import { LanguagePicker, type SpokenLanguage } from '@/shared/components/LanguagePicker';
import { SkillAutocomplete } from '@/shared/components/SkillAutocomplete';
import { TagPicker } from '@/shared/components/TagPicker';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group';

// Onboarding steps (PP1.3-S09, ACC-07, D-261): each one reads its draft from the profile, turns
// it into the PATCH /me/profile body for its own fields only, and renders its inputs. Steps 1–4
// came in S09; S10 adds interests, sectors, goals and visibility. Profile editing reuses them (S13).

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

type Codes = { value: string[]; onChange: (v: string[]) => void };

/** One vocabulary as toggle chips: `vocab` names the label group, `legend` the string key. */
function CodesInput({
  legend,
  options,
  vocab,
  ...props
}: Codes & { legend: string; options: readonly string[]; vocab: string }) {
  const { t } = useTranslation(['onboarding', 'vocab']);
  return (
    <TagPicker
      legend={t(legend)}
      options={options}
      label={(code) => t(`vocab:${vocab}.${code}`)}
      max={p.tagsPerKindMax}
      {...props}
    />
  );
}

type Goals = { lookingFor: string[]; canHelpWith: string[] };
const LOOKING = {
  legend: 'onboarding:steps.goals.lookingFor',
  options: LOOKING_FOR,
  vocab: 'lookingFor',
} as const;
const HELPING = {
  legend: 'onboarding:steps.goals.canHelpWith',
  options: CAN_HELP_WITH,
  vocab: 'canHelpWith',
} as const;

function GoalsInput({ value, onChange }: { value: Goals; onChange: (v: Goals) => void }) {
  return (
    <div className="flex flex-col gap-8">
      <CodesInput
        {...LOOKING}
        value={value.lookingFor}
        onChange={(lookingFor) => onChange({ ...value, lookingFor })}
      />
      <CodesInput
        {...HELPING}
        value={value.canHelpWith}
        onChange={(canHelpWith) => onChange({ ...value, canHelpWith })}
      />
    </div>
  );
}

export type Visibility = 'members' | 'public';
const VISIBILITY: readonly Visibility[] = ['members', 'public'];

/** PRF-06: Members only is preselected; one plain line per option (LEG-01, D-263). */
export function VisibilityInput(props: { value: Visibility; onChange: (v: Visibility) => void }) {
  const { t } = useTranslation(['onboarding']);
  return (
    <RadioGroup
      aria-label={t('onboarding:steps.visibility.legend')}
      value={props.value}
      onValueChange={(v) => props.onChange(v as Visibility)}
      className="gap-4"
    >
      {VISIBILITY.map((option) => (
        <div key={option} className="flex items-start gap-3">
          <RadioGroupItem
            id={`visibility-${option}`}
            value={option}
            aria-describedby={`visibility-${option}-hint`}
            className="mt-0.5"
          />
          <div className="flex flex-col gap-1">
            <Label htmlFor={`visibility-${option}`}>
              {t(`onboarding:steps.visibility.${option}.label`)}
            </Label>
            <p id={`visibility-${option}-hint`} className="text-sm text-muted-foreground">
              {t(`onboarding:steps.visibility.${option}.hint`)}
            </p>
          </div>
        </div>
      ))}
    </RadioGroup>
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
    render: (value, onChange) => (
      <CodesInput
        legend="onboarding:steps.roles.legend"
        options={ROLES}
        vocab="roles"
        value={value}
        onChange={onChange}
      />
    ),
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
  step<string[]>({
    id: 'interests',
    titleKey: 'onboarding:steps.interests.title',
    fromProfile: (profile) => profile.tags.interest,
    toPatch: (interest) => ({ tags: { interest } }),
    render: (value, onChange) => (
      // Interests use the sector codes (plan Q-6).
      <CodesInput
        legend="onboarding:steps.interests.legend"
        options={SECTORS}
        vocab="sectors"
        value={value}
        onChange={onChange}
      />
    ),
  }),
  step<string[]>({
    id: 'sectors',
    titleKey: 'onboarding:steps.sectors.title',
    fromProfile: (profile) => profile.tags.sector,
    toPatch: (sector) => ({ tags: { sector } }),
    render: (value, onChange) => (
      <CodesInput
        legend="onboarding:steps.sectors.legend"
        options={SECTORS}
        vocab="sectors"
        value={value}
        onChange={onChange}
      />
    ),
  }),
  step<Goals>({
    id: 'goals',
    titleKey: 'onboarding:steps.goals.title',
    fromProfile: ({ tags }) => ({ lookingFor: tags.lookingFor, canHelpWith: tags.canHelpWith }),
    toPatch: (goals) => ({ tags: goals }),
    render: (value, onChange) => <GoalsInput value={value} onChange={onChange} />,
  }),
  step<Visibility>({
    id: 'visibility',
    titleKey: 'onboarding:steps.visibility.title',
    fromProfile: (profile) => profile.visibility ?? 'members',
    // "Finish setup" records the choice as consent even when unchanged; skipping records nothing (D-263, A-2).
    toPatch: (visibility) => ({ visibility, confirmVisibility: true }),
    render: (value, onChange) => <VisibilityInput value={value} onChange={onChange} />,
  }),
];
