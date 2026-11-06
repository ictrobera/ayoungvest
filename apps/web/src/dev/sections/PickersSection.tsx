import { ROLES, SECTORS } from '@ayoungvest/shared/vocab';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Example, GallerySection } from './GallerySection';

import { CountrySelect } from '@/shared/components/CountrySelect';
import { LanguagePicker, type SpokenLanguage } from '@/shared/components/LanguagePicker';
import { SkillAutocomplete } from '@/shared/components/SkillAutocomplete';
import { TagPicker } from '@/shared/components/TagPicker';
import { Label } from '@/shared/ui/label';

// Profile pickers (PP1.3-S08, D-260) in the dev gallery: dev and test builds only.
export function PickersSection() {
  const { t } = useTranslation(['vocab']);
  const [roles, setRoles] = useState<string[]>(['founder']);
  const [sectors, setSectors] = useState<string[]>(['agritech', 'climate']);
  const [country, setCountry] = useState<string | null>('ET');
  const [languages, setLanguages] = useState<SpokenLanguage[]>([
    { code: 'am', proficiency: 'native' },
  ]);
  const [skills, setSkills] = useState<string[]>(['UX design', 'ዲዛይን']);
  return (
    <GallerySection id="pickers" title="Profile pickers">
      <Example title="TagPicker (roles, cap 15)">
        <TagPicker
          legend="Roles"
          options={ROLES}
          label={(code) => t(`vocab:roles.${code}`)}
          value={roles}
          onChange={setRoles}
          max={15}
        />
      </Example>
      <Example title="TagPicker at its cap (sectors, cap 2)">
        <TagPicker
          legend="Sectors"
          options={SECTORS}
          label={(code) => t(`vocab:sectors.${code}`)}
          value={sectors}
          onChange={setSectors}
          max={2}
        />
      </Example>
      <Example title="CountrySelect">
        <div className="flex w-72 flex-col gap-1.5">
          <Label htmlFor="gallery-country">Country</Label>
          <CountrySelect id="gallery-country" value={country} onChange={setCountry} />
        </div>
      </Example>
      <Example title="LanguagePicker">
        <LanguagePicker
          legend="Languages you speak"
          value={languages}
          onChange={setLanguages}
          max={15}
        />
      </Example>
      <Example title="SkillAutocomplete">
        <div className="flex w-full max-w-md flex-col gap-1.5">
          <Label htmlFor="gallery-skills">Skills</Label>
          <SkillAutocomplete id="gallery-skills" value={skills} onChange={setSkills} max={30} />
        </div>
      </Example>
    </GallerySection>
  );
}
