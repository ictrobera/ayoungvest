import type { Profile } from '@ayoungvest/shared';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';

import { STEPS } from '../components/steps/steps';

import { useCompleteOnboarding, useMyProfile, useUpdateMyProfile } from '@/features/profile/hooks';
import { profilePath } from '@/features/profile/resolve-param';
import { errorMessage } from '@/shared/api/error-messages';
import { PageMeta } from '@/shared/components/PageMeta';
import type { SkeletonVariant } from '@/shared/components/states/LoadingSkeleton';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { Button } from '@/shared/ui/button';

// Onboarding (PP1.3-S09, ACC-07, USE-01, D-261): one step at a time, every step skippable. The
// step is in the URL (?step=2), so a refresh keeps the place; drafts survive Back and "Skip for
// now". Continue saves only that step's fields (PATCH /me/profile) and keeps the values on an
// error. The last step ("Finish setup", D-266) finishes (POST /me/onboarding/complete, even
// with nothing filled in) and opens the member's profile (D-261, D-264).

const DETAIL: SkeletonVariant = 'detail';

export function OnboardingWizard() {
  const { t } = useTranslation(['auth']);
  const profile = useMyProfile();
  return (
    <section className="mx-auto w-full max-w-2xl py-6">
      <PageMeta title={t('auth:onboarding.title')} />
      <h1 className="text-2xl font-semibold tracking-tight">{t('auth:onboarding.title')}</h1>
      <QueryBoundary query={profile} skeleton={DETAIL}>
        {(data) => <Wizard profile={data} />}
      </QueryBoundary>
    </section>
  );
}

function Wizard({ profile }: { profile: Profile }) {
  const { t } = useTranslation(['onboarding', 'errors']);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const index = Math.min(Math.max(Number(params.get('step') ?? '1') || 1, 1), STEPS.length) - 1;
  const step = STEPS[index]!;
  const last = index === STEPS.length - 1;
  const [drafts, setDrafts] = useState<Record<string, unknown>>(() =>
    Object.fromEntries(STEPS.map((s) => [s.id, s.fromProfile(profile)])),
  );
  const [problem, setProblem] = useState<string | null>(null);
  // R4-F2 (A-2, D-610): the buttons are disabled while a step saves, so focus fell to <body> and
  // the next step started again from the top of the page. A new step takes focus on its heading.
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shownRef = useRef(index);
  useEffect(() => {
    if (shownRef.current === index) return;
    shownRef.current = index;
    headingRef.current?.focus();
  }, [index]);
  const save = useUpdateMyProfile();
  const complete = useCompleteOnboarding();
  const busy = save.isPending || complete.isPending;

  const go = (to: number) => {
    setProblem(null);
    setParams({ step: String(to + 1) });
  };
  const advance = async () => {
    if (!last) return go(index + 1);
    await complete.mutateAsync();
    void navigate(profilePath(profile.userId), { replace: true });
  };
  const failed = (error: unknown) => {
    const { key, values } = errorMessage(error);
    setProblem(t(key, values ?? {}));
  };
  const next = async () => {
    try {
      await save.mutateAsync(step.toPatch(drafts[step.id]));
      await advance();
    } catch (error) {
      failed(error);
    }
  };
  const skip = () => advance().catch(failed);

  return (
    <div className="mt-2">
      <p className="text-sm text-muted-foreground">{t('onboarding:intro')}</p>
      <p aria-live="polite" className="mt-6 text-sm font-medium text-primary">
        {t('onboarding:progress', { current: index + 1, total: STEPS.length })}
      </p>
      <h2 ref={headingRef} tabIndex={-1} className="mt-1 text-xl font-semibold focus:outline-none">
        {t(step.titleKey)}
      </h2>
      <div className="mt-6">
        {step.render(drafts[step.id], (draft) => setDrafts({ ...drafts, [step.id]: draft }))}
      </div>
      <div role="alert" className="mt-4 text-sm text-destructive empty:hidden">
        {problem}
      </div>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        {index > 0 && (
          <Button type="button" variant="ghost" disabled={busy} onClick={() => go(index - 1)}>
            {t('onboarding:actions.back')}
          </Button>
        )}
        <div className="ml-auto flex gap-3">
          <Button type="button" variant="outline" disabled={busy} onClick={() => void skip()}>
            {t('onboarding:actions.skip')}
          </Button>
          <Button type="button" disabled={busy} onClick={() => void next()}>
            {last ? t('onboarding:actions.finish') : t('onboarding:actions.continue')}
          </Button>
        </div>
      </div>
    </div>
  );
}
