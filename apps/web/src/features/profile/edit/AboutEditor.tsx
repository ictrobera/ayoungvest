import { profilePatchSchema, type Profile, type ProfilePatchInput } from '@ayoungvest/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useUpdateMyProfile } from '../hooks';

import { EditSection, useSaved } from './EditSection';
import { useFieldMessage } from './field-message';
import { LinksEditor, toRow, type LinkRow } from './LinksEditor';

import { STEPS } from '@/features/onboarding/components/steps/steps';
import { isApiError } from '@/shared/api/api-error';
import { errorMessage } from '@/shared/api/error-messages';
import { Button } from '@/shared/ui/button';

// About (PP1.3-S13, PRF-01, ACC-07 "edited later"): the onboarding pickers for roles, languages,
// skills, interests, sectors and goals, plus links, saved together in one PATCH. Checked with
// the shared schema first; link errors show at the field, others above the button.

const PICKERS = STEPS.filter((step) => step.id !== 'location' && step.id !== 'visibility');

/** The first code per field, keyed by path (`links.2.url`). */
function codesByPath(issues: readonly { path: PropertyKey[]; message: string }[]) {
  const codes: Record<string, string> = {};
  for (const issue of issues) codes[issue.path.map(String).join('.')] ??= issue.message;
  return codes;
}

function toPatch(drafts: Record<string, unknown>, rows: LinkRow[]): ProfilePatchInput {
  const patch: ProfilePatchInput = { links: rows.map(({ label, url }) => ({ label, url })) };
  const tags: NonNullable<ProfilePatchInput['tags']> = {};
  for (const step of PICKERS) {
    const { tags: stepTags, ...rest } = step.toPatch(drafts[step.id]);
    Object.assign(patch, rest);
    Object.assign(tags, stepTags);
  }
  return { ...patch, tags };
}

export function AboutEditor({ profile }: { profile: Profile }) {
  const { t } = useTranslation(['profile', 'common']);
  const message = useFieldMessage();
  const save = useUpdateMyProfile();
  const saved = useSaved();
  const [drafts, setDrafts] = useState<Record<string, unknown>>(() =>
    Object.fromEntries(PICKERS.map((step) => [step.id, step.fromProfile(profile)])),
  );
  const [links, setLinks] = useState<LinkRow[]>(() => profile.links.map(toRow));
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async () => {
    const patch = toPatch(drafts, links);
    const checked = profilePatchSchema.safeParse(patch);
    const found: Record<string, string> = checked.success ? {} : codesByPath(checked.error.issues);
    setCodes(found);
    // Link errors show at their field; anything else above the button.
    const other = Object.entries(found).find(([path]) => !path.startsWith('links.'))?.[1];
    setProblem(other ? message(other) : null);
    if (!checked.success) return;
    try {
      await save.mutateAsync(patch);
      saved();
    } catch (error) {
      const fields = isApiError(error) ? error.details?.fieldErrors : undefined;
      const code = Object.values((fields ?? {}) as Record<string, string[]>)[0]?.[0];
      const { key, values } = errorMessage(error);
      setProblem(code ? message(code) : t(key, values ?? {}));
    }
  };

  const linkErrors = Object.fromEntries(
    Object.entries(codes)
      .filter(([path]) => path.startsWith('links.'))
      .map(([path, code]) => [path.slice('links.'.length), message(code)]),
  );

  return (
    <EditSection title={t('profile:page.about')}>
      <div className="flex flex-col gap-8">
        {PICKERS.map((step) => (
          <div key={step.id}>
            {step.render(drafts[step.id], (draft) => setDrafts({ ...drafts, [step.id]: draft }))}
          </div>
        ))}
        <LinksEditor value={links} onChange={setLinks} errors={linkErrors} />
      </div>
      <div role="alert" className="text-sm text-destructive empty:hidden">
        {problem}
      </div>
      <Button
        type="button"
        className="self-start"
        disabled={save.isPending}
        onClick={() => void submit()}
      >
        {t('common:actions.saveChanges')}
      </Button>
    </EditSection>
  );
}
