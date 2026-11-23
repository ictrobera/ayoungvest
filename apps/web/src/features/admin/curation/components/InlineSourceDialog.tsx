import { PERMITTED_USES, type OpportunitySourceDto } from '@ayoungvest/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { registerSource } from '../api';

import { isApiError } from '@/shared/api/api-error';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { SELECT_TRIGGER_CLASS } from '@/shared/ui/select-trigger-class';
import { Textarea } from '@/shared/ui/textarea';
import { showToast } from '@/shared/ui/toast';

// Registering a source from the listing form (PP1.10-S08c; C-6, LEG-05; D-422): the same register as
// the sources page (S09), audited. Its domains, what its terms permit and when they were read. A
// domain belongs to one source only; the dialog names the ones already taken.

type Draft = {
  name: string;
  domains: string;
  permittedUse: string;
  termsUrl: string;
  termsNote: string;
  termsCheckedAt: string;
};
const EMPTY: Draft = {
  name: '',
  domains: '',
  permittedUse: 'unknown',
  termsUrl: '',
  termsNote: '',
  termsCheckedAt: '',
};
const FIELDS = ['name', 'domains', 'termsUrl', 'termsCheckedAt'] as const;

export function InlineSourceDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (source: OpportunitySourceDto) => void;
}) {
  const { t } = useTranslation(['opportunities', 'errors']);
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (name: keyof Draft) => (value: string) => setDraft((d) => ({ ...d, [name]: value }));
  const setNote = set('termsNote');
  const setUse = set('permittedUse');
  const save = useMutation({
    mutationFn: () =>
      registerSource({
        name: draft.name,
        domains: draft.domains
          .split(/[,\s]+/)
          .map((d) => d.trim())
          .filter(Boolean),
        permittedUse: draft.permittedUse,
        termsUrl: draft.termsUrl.trim() || null,
        termsNote: draft.termsNote,
        termsCheckedAt: draft.termsCheckedAt || null,
      }),
    onSuccess: (source) => {
      // In the list at once, so the form can choose it before the list reloads.
      queryClient.setQueryData<OpportunitySourceDto[]>(keys.admin.sources(), (rows = []) => [
        ...rows.filter((row) => row.id !== source.id),
        source,
      ]);
      void queryClient.invalidateQueries({ queryKey: keys.admin.sources() });
      setDraft(EMPTY);
      setProblem(null);
      onCreated(source);
      onOpenChange(false);
    },
    onError: (error) => {
      if (isApiError(error) && error.code === 'SOURCE_DOMAIN_TAKEN') {
        const taken = (error.details?.domains as string[] | undefined) ?? [];
        setProblem(t('opportunities:sources.taken', { domains: taken.join(', ') }));
        return;
      }
      if (isApiError(error) && error.status === 422) {
        setProblem(t('opportunities:sources.invalid'));
        return;
      }
      const { key, values } = errorMessage(error);
      void showToast((toast) => toast.error(t(key, values ?? {})));
    },
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('opportunities:sources.registerTitle')}</DialogTitle>
          <DialogDescription>{t('opportunities:sources.registerText')}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          {FIELDS.map((name) => (
            <div key={name} className="flex flex-col gap-1.5">
              <Label htmlFor={`source-${name}`}>{t(`opportunities:sources.${name}`)}</Label>
              <Input
                id={`source-${name}`}
                type={name === 'termsCheckedAt' ? 'date' : 'text'}
                value={draft[name]}
                onChange={(event) => set(name)(event.target.value)}
              />
            </div>
          ))}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="source-permittedUse">{t('opportunities:sources.permittedUse')}</Label>
            <select
              id="source-permittedUse"
              value={draft.permittedUse}
              onChange={(event) => setUse(event.target.value)}
              data-size="default"
              className={`${SELECT_TRIGGER_CLASS} w-full bg-background`}
            >
              {PERMITTED_USES.map((use) => (
                <option key={use} value={use}>
                  {t(`opportunities:sources.uses.${use}`)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="source-termsNote">{t('opportunities:sources.termsNote')}</Label>
            <Textarea
              id="source-termsNote"
              rows={2}
              value={draft.termsNote}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
          {problem && (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button type="button" disabled={save.isPending} onClick={() => save.mutate()}>
            {t('opportunities:sources.register')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
