import { PERMITTED_USES, type OpportunitySourceDto } from '@ayoungvest/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { registerSource, updateSource } from '../api';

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

// A source, added or edited (PP1.10-S08c from the listing form; S09a from the Sources page; C-6,
// LEG-05; D-422): its domains, what its terms permit, when they were read and what they say. A
// domain belongs to one source only; the dialog names the ones already taken. Switching a
// permitted source to "not permitted" asks first: its open listings go back to drafts (and
// switching back later republishes nothing, A-9). Audited by the API.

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
const PUBLISHABLE = new Set(['link_and_summary', 'full_text_permitted']);

const draftOf = (s: OpportunitySourceDto | null): Draft =>
  s
    ? {
        name: s.name,
        domains: s.domains.join(', '),
        permittedUse: s.permittedUse,
        termsUrl: s.termsUrl ?? '',
        termsNote: s.termsNote ?? '',
        termsCheckedAt: s.termsCheckedAt ?? '',
      }
    : EMPTY;

export function SourceDialog({
  open,
  onOpenChange,
  source = null,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The source to edit; none to register a new one. */
  source?: OpportunitySourceDto | null;
  onSaved: (source: OpportunitySourceDto) => void;
}) {
  const { t } = useTranslation(['opportunities', 'errors']);
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft>(() => draftOf(source));
  const [problem, setProblem] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const set = (name: keyof Draft) => (value: string) => setDraft((d) => ({ ...d, [name]: value }));
  const setNote = set('termsNote');
  const setUse = set('permittedUse');
  const body = () => ({
    name: draft.name,
    domains: draft.domains
      .split(/[,\s]+/)
      .map((d) => d.trim())
      .filter(Boolean),
    permittedUse: draft.permittedUse,
    termsUrl: draft.termsUrl.trim() || null,
    termsNote: draft.termsNote,
    termsCheckedAt: draft.termsCheckedAt || null,
  });
  const save = useMutation({
    mutationFn: () => (source ? updateSource(source.id, body()) : registerSource(body())),
    onSuccess: (saved) => {
      // In the list at once, so the listing form can choose it before the list reloads.
      queryClient.setQueryData<OpportunitySourceDto[]>(keys.admin.sources(), (rows = []) => [
        ...rows.filter((row) => row.id !== saved.id),
        saved,
      ]);
      void queryClient.invalidateQueries({ queryKey: keys.admin.sources() });
      if (!source) setDraft(EMPTY);
      setProblem(null);
      setConfirming(false);
      onSaved(saved);
      onOpenChange(false);
    },
    onError: (error) => {
      setConfirming(false);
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
  const unpublishes =
    !!source && PUBLISHABLE.has(source.permittedUse) && draft.permittedUse === 'not_permitted';
  const submit = () => (unpublishes && !confirming ? setConfirming(true) : save.mutate());

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {source
              ? t('opportunities:sources.editTitle')
              : t('opportunities:sources.registerTitle')}
          </DialogTitle>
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
          {confirming && source && (
            <p role="alert" className="rounded-md border border-destructive/50 p-3 text-sm">
              {t('opportunities:sources.notPermittedWarning', { count: source.listingCount })}
            </p>
          )}
          {problem && (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant={confirming ? 'destructive' : 'default'}
            disabled={save.isPending}
            onClick={submit}
          >
            {confirming
              ? t('opportunities:sources.confirmNotPermitted')
              : source
                ? t('opportunities:sources.saveSource')
                : t('opportunities:sources.register')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
