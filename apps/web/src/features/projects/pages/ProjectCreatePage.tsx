import { createProjectSchema, type CreateProjectInput } from '@ayoungvest/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { RequiredFields } from '../components/RequiredFields';
import { useUnsavedWarning } from '../edit/useUnsavedWarning';
import { useCreateProject } from '../hooks';

import { projectEditPath } from '@/app/routes';
import { VerifyEmailPrompt } from '@/features/auth/components/VerifyEmailPrompt';
import { errorMessage } from '@/shared/api/error-messages';
import { PageMeta } from '@/shared/components/PageMeta';
import { applyServerErrors } from '@/shared/lib/form-errors';
import { Button } from '@/shared/ui/button';
import { Form } from '@/shared/ui/form';

// /projects/new (PP1.6-S09, PRJ-01, UI-05, USE-01): the five required fields first; the project
// starts as a private draft and opens in the editor for everything else. What was typed stays on
// an error. Members whose email isn't confirmed see the verify prompt instead of the button.

const EMPTY: CreateProjectInput = {
  title: '',
  summary: '',
  type: '',
  stage: '',
  primarySector: '',
};
const resolver = zodResolver(createProjectSchema);

export function ProjectCreatePage() {
  const { t } = useTranslation(['projects']);
  const navigate = useNavigate();
  const create = useCreateProject();
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm<CreateProjectInput>({ resolver, defaultValues: EMPTY });
  useUnsavedWarning(form.formState.isDirty && !create.isSuccess);

  const onSubmit = form.handleSubmit(async (input) => {
    setProblem(null);
    try {
      const project = await create.mutateAsync(input);
      await navigate(projectEditPath(project.id));
    } catch (error) {
      if (applyServerErrors(form, error)) return;
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    }
  });

  return (
    <section className="mx-auto flex w-full max-w-xl flex-col gap-6 py-6">
      <PageMeta title={t('projects:create.title')} />
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t('projects:create.title')}</h1>
        <p className="text-muted-foreground">{t('projects:create.intro')}</p>
      </div>
      <Form {...form}>
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
          <RequiredFields control={form.control} />
          <div role="alert" className="text-sm text-destructive empty:hidden">
            {problem}
          </div>
          <VerifyEmailPrompt>
            <Button type="submit" className="self-start" disabled={create.isPending}>
              {t('projects:create.submit')}
            </Button>
          </VerifyEmailPrompt>
        </form>
      </Form>
    </section>
  );
}
