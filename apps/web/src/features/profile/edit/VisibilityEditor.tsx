import type { Profile } from '@ayoungvest/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useUpdateMyProfile } from '../hooks';

import { EditSection, useSaved } from './EditSection';

import { VisibilityInput, type Visibility } from '@/features/onboarding/components/steps/steps';
import { errorMessage } from '@/shared/api/error-messages';

// Visibility (PP1.3-S13, PRF-06): the onboarding choice and explanations. A change saves at once
// and the server records it as consent (D-263); on an error the previous choice comes back.

export function VisibilityEditor({ profile }: { profile: Profile }) {
  const { t } = useTranslation(['profile', 'onboarding']);
  const save = useUpdateMyProfile();
  const saved = useSaved('profile:edit.visibilitySaved');
  const [value, setValue] = useState<Visibility>(profile.visibility ?? 'members');
  const [problem, setProblem] = useState<string | null>(null);

  const change = async (next: Visibility) => {
    const previous = value;
    setValue(next);
    setProblem(null);
    try {
      await save.mutateAsync({ visibility: next });
      saved();
    } catch (error) {
      setValue(previous);
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    }
  };

  return (
    <EditSection title={t('onboarding:steps.visibility.title')}>
      <VisibilityInput value={value} onChange={(next) => void change(next)} />
      <div role="alert" className="text-sm text-destructive empty:hidden">
        {problem}
      </div>
    </EditSection>
  );
}
