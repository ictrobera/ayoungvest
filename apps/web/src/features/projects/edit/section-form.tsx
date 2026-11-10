import type { ProjectDto, ProjectSection } from '@ayoungvest/shared';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type BaseSyntheticEvent,
  type ReactNode,
} from 'react';
import {
  useForm,
  useWatch,
  type DefaultValues,
  type FieldValues,
  type Resolver,
} from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useSaveSection } from '../hooks';

import { ConflictReviewDialog, type Conflict } from './ConflictReviewDialog';
import { localCopy, type LocalCopy } from './local-copy';
import { useReportStatus } from './save-status';
import { useUnsavedWarning } from './useUnsavedWarning';

import { EditSection, useSaved } from '@/features/profile/edit/EditSection';
import { isApiError, NetworkError } from '@/shared/api/api-error';
import { errorMessage } from '@/shared/api/error-messages';
import { applyServerErrors } from '@/shared/lib/form-errors';
import { Button } from '@/shared/ui/button';
import { Form } from '@/shared/ui/form';

// One editor section (PP1.6-S09–S11, UI-05): its own form, checked with the shared schema, saved
// from the version it was loaded at. Autosave (S11): every 30 seconds while there are changes,
// when focus leaves the section, and when leaving the page (those three, and the button, are
// history checkpoints). A copy of the changes is kept on this device until the server has them,
// and offered back on the next visit. Offline saves retry when the connection returns. A conflict
// stops autosave for the section until the person chooses in the side-by-side review.

export const AUTOSAVE_MS = 30_000;
const COPY_DELAY_MS = 500;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const RESTORE = 'restore';
const DISCARD = 'discard';

export function useSectionForm<T extends FieldValues>(options: {
  project: ProjectDto;
  section: ProjectSection;
  resolver: Resolver<T>;
  valuesOf: (project: ProjectDto) => T;
  /** What is sent, when it differs from the form values. */
  toFields?: (values: T) => Record<string, unknown>;
}) {
  const { project, section, valuesOf, toFields } = options;
  const { t } = useTranslation(['projects']);
  const save = useSaveSection(project.id, section);
  const saved = useSaved('projects:edit.saved');
  const report = useReportStatus();
  const [problem, setProblem] = useState<string | null>(null);
  const [conflict, setConflict] = useState<Conflict<T> | null>(null);
  const [restore, setRestore] = useState<LocalCopy<T> | null>(null);
  const form = useForm<T>({
    resolver: options.resolver,
    defaultValues: valuesOf(project) as DefaultValues<T>,
  });
  const versionRef = useRef(project.sectionVersions?.[section] ?? 0);
  const busyRef = useRef(false);
  const blockedRef = useRef(false); // a conflict is open
  const retryRef = useRef(false); // offline: try again when back online
  useUnsavedWarning(form.formState.isDirty);

  const send = useCallback(
    async (values: T, how: { checkpoint: boolean; manual?: boolean; keepalive?: boolean }) => {
      if (busyRef.current || blockedRef.current) return;
      busyRef.current = true;
      // What the form holds now (before the schema trims it), to see if typing went on.
      const typed = JSON.stringify(form.getValues());
      setProblem(null);
      report(section, { kind: 'saving' });
      try {
        const next = await save.mutateAsync({
          expectedVersion: versionRef.current,
          fields: toFields ? toFields(values) : values,
          checkpoint: how.checkpoint,
          ...(how.keepalive ? { keepalive: true } : {}),
        });
        versionRef.current = next.sectionVersions?.[section] ?? versionRef.current + 1;
        retryRef.current = false;
        // Typing may have gone on while saving: keep those changes for the next save.
        if (JSON.stringify(form.getValues()) === typed) {
          form.reset(valuesOf(next));
          await localCopy.clear(project.id, section);
        }
        report(section, { kind: 'saved', at: new Date() });
        if (how.manual) saved();
      } catch (error) {
        const details = isApiError(error)
          ? (error.details as
              { current?: Partial<ProjectDto>; currentVersion?: number } | undefined)
          : undefined;
        if (isApiError(error) && error.code === 'EDIT_CONFLICT' && details?.current) {
          blockedRef.current = true;
          setConflict({
            theirs: valuesOf({ ...project, ...details.current }),
            version: details.currentVersion ?? versionRef.current,
          });
          report(section, { kind: 'conflict' });
        } else if (error instanceof NetworkError) {
          retryRef.current = true;
          report(section, { kind: 'offline' });
        } else {
          report(section, { kind: 'error' });
          if (!applyServerErrors(form, error)) {
            const { key, values: params } = errorMessage(error);
            setProblem(t(key, params ?? {}));
          }
        }
      } finally {
        busyRef.current = false;
      }
    },
    [form, project, report, save, saved, section, t, toFields, valuesOf],
  );

  /** Saves the current values if they changed and pass the schema (else the errors show). */
  const flush = useCallback(
    (how: { checkpoint: boolean; keepalive?: boolean }) => {
      if (!form.formState.isDirty) return;
      void form.handleSubmit((values) => send(values, how))();
    },
    [form, send],
  );

  // Every 30 seconds, when the connection returns, and when the page is hidden or left. Once per
  // mount: the latest `flush` is read from a ref, so a save (which updates the project) doesn't
  // count as leaving.
  const latestRef = useRef(flush);
  useEffect(() => {
    latestRef.current = flush;
  }, [flush]);
  useEffect(() => {
    const flush = (how: { checkpoint: boolean; keepalive?: boolean }) => latestRef.current(how);
    const timer = setInterval(() => flush({ checkpoint: false }), AUTOSAVE_MS);
    const online = () => retryRef.current && flush({ checkpoint: false });
    const hidden = () =>
      document.visibilityState === 'hidden' && flush({ checkpoint: true, keepalive: true });
    window.addEventListener('online', online);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', online);
      document.removeEventListener('visibilitychange', hidden);
      flush({ checkpoint: true, keepalive: true }); // leaving the editor inside the app
    };
  }, []);

  // The device copy, a moment after each change; and the offer to restore one on arrival.
  const watched = useWatch({ control: form.control });
  const { isDirty } = form.formState;
  useEffect(() => {
    if (!isDirty) return;
    const timer = setTimeout(() => {
      void localCopy.write(project.id, section, {
        values: watched as T,
        version: versionRef.current,
        at: Date.now(),
      });
    }, COPY_DELAY_MS);
    return () => clearTimeout(timer);
  }, [watched, isDirty, project.id, section]);
  useEffect(() => {
    void localCopy.read<T>(project.id, section).then((copy) => {
      if (copy && !same(copy.values, form.getValues())) setRestore(copy);
    });
  }, [form, project.id, section]);

  const resolveConflict = (choice: 'mine' | 'theirs') => {
    if (!conflict) return;
    blockedRef.current = false;
    versionRef.current = conflict.version;
    setConflict(null);
    if (choice === 'mine') {
      void form.handleSubmit((values) => send(values, { checkpoint: true, manual: true }))();
    } else {
      form.reset(conflict.theirs);
      void localCopy.clear(project.id, section);
      report(section, { kind: 'idle' });
    }
  };
  const resolveRestore = (choice: 'restore' | 'discard') => {
    // Dirty against the saved values, so autosave sends them.
    if (choice === 'restore' && restore) form.reset(restore.values, { keepDefaultValues: true });
    else void localCopy.clear(project.id, section);
    setRestore(null);
  };

  return {
    form,
    onSubmit: (event?: BaseSyntheticEvent) =>
      form.handleSubmit((values) => send(values, { checkpoint: true, manual: true }))(event),
    onBlur: () => flush({ checkpoint: true }),
    problem,
    pending: save.isPending,
    conflict,
    resolveConflict,
    restore: restore !== null,
    resolveRestore,
  };
}

type SectionState<T extends FieldValues> = ReturnType<typeof useSectionForm<T>>;

/** The section's heading, form, restore offer, conflict review, problem line and save button. */
export function SectionShell<T extends FieldValues>({
  title,
  readOnly,
  state,
  children,
}: {
  title: string;
  readOnly: boolean;
  state: SectionState<T>;
  children: ReactNode;
}) {
  const { t } = useTranslation(['common', 'projects']);
  return (
    <EditSection title={title}>
      {state.restore && !readOnly && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-md border p-3 text-sm"
        >
          <span>{t('projects:autosave.restore')}</span>
          <Button size="sm" onClick={() => state.resolveRestore(RESTORE)}>
            {t('projects:autosave.restoreAction')}
          </Button>
          <Button size="sm" variant="outline" onClick={() => state.resolveRestore(DISCARD)}>
            {t('projects:autosave.discardAction')}
          </Button>
        </div>
      )}
      <Form {...state.form}>
        <form
          noValidate
          onSubmit={state.onSubmit}
          onBlur={(event) => {
            // Only when focus leaves the whole section.
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) state.onBlur();
          }}
        >
          <fieldset disabled={readOnly} className="flex max-w-xl flex-col gap-4">
            {children}
            <div role="alert" className="text-sm text-destructive empty:hidden">
              {state.problem}
            </div>
            {!readOnly && (
              <Button type="submit" className="self-start" disabled={state.pending}>
                {t('common:actions.saveChanges')}
              </Button>
            )}
          </fieldset>
        </form>
      </Form>
      {state.conflict && (
        <ConflictReviewDialog
          conflict={state.conflict}
          mine={state.form.getValues()}
          onResolve={state.resolveConflict}
        />
      )}
    </EditSection>
  );
}
