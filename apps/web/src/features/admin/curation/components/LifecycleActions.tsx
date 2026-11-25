import type { CurationOpportunityDto } from '@ayoungvest/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { changeListing, setListingHidden, type ListingChange } from '../api';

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
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';
import { showToast } from '@/shared/ui/toast';

// A listing's actions (PP1.10-S08c; OPP-01–03, OPP-07 hooks): publish a draft (or see every reason it
// can't be published yet), mark it checked against its source, close an open listing, archive it,
// and hide or unhide it with a reason (kept in the audit log). Only the actions its state allows.

const REASON_MIN = 5;

function HideDialog({
  listing,
  open,
  onOpenChange,
}: {
  listing: CurationOpportunityDto;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation(['opportunities', 'errors']);
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');
  const hide = !listing.hidden;
  const save = useMutation({
    mutationFn: () => setListingHidden(listing.id, hide, reason.trim()),
    onSuccess: (data) => {
      queryClient.setQueryData(keys.admin.curationListing(listing.id), data);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'curation'] });
      setReason('');
      onOpenChange(false);
    },
    onError: (error) => {
      const { key, values } = errorMessage(error);
      void showToast((toast) => toast.error(t(key, values ?? {})));
    },
  });
  const title = hide
    ? t('opportunities:actions.hideTitle')
    : t('opportunities:actions.unhideTitle');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {hide ? t('opportunities:actions.hideText') : t('opportunities:actions.unhideText')}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="hide-reason">{t('opportunities:actions.reason')}</Label>
          <Textarea
            id="hide-reason"
            rows={2}
            maxLength={300}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </div>
        <DialogFooter>
          <Button
            type="button"
            disabled={save.isPending || reason.trim().length < REASON_MIN}
            onClick={() => save.mutate()}
          >
            {hide ? t('opportunities:actions.hide') : t('opportunities:actions.unhide')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function LifecycleActions({ listing }: { listing: CurationOpportunityDto }) {
  const { t } = useTranslation(['opportunities', 'errors']);
  const queryClient = useQueryClient();
  const [problems, setProblems] = useState<string[]>([]);
  const [hiding, setHiding] = useState(false);
  const change = useMutation({
    mutationFn: (what: ListingChange) => changeListing(listing.id, what),
    onSuccess: (_data, what) => {
      setProblems([]);
      void queryClient.invalidateQueries({ queryKey: keys.admin.curationListing(listing.id) });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'curation'] });
      void showToast((toast) => toast.success(t(`opportunities:actions.done.${what}`)));
    },
    onError: (error) => {
      const reasons = isApiError(error) ? error.details?.problems : undefined;
      if (Array.isArray(reasons)) {
        setProblems(reasons as string[]);
        return;
      }
      const { key, values } = errorMessage(error);
      void showToast((toast) => toast.error(t(key, values ?? {})));
    },
  });
  const problemText = (code: string) => {
    const [kind, field] = code.split(':');
    return kind === 'REQUIRED' && field
      ? t('opportunities:actions.problems.REQUIRED', { field: t(`opportunities:form.${field}`) })
      : t(`opportunities:actions.problems.${kind}`);
  };
  const run = (what: ListingChange) => () => change.mutate(what);
  const publish = run('publish');
  const markChecked = run('mark-checked');
  const close = run('close');
  const archive = run('archive');
  return (
    <div className="flex flex-col gap-3 rounded-md border p-4">
      <div className="flex flex-wrap gap-2">
        {listing.status === 'draft' && (
          <Button type="button" disabled={change.isPending} onClick={publish}>
            {t('opportunities:actions.publish')}
          </Button>
        )}
        <Button type="button" variant="outline" disabled={change.isPending} onClick={markChecked}>
          {t('opportunities:actions.markChecked')}
        </Button>
        {listing.status === 'open' && (
          <Button type="button" variant="outline" disabled={change.isPending} onClick={close}>
            {t('opportunities:actions.close')}
          </Button>
        )}
        {listing.status !== 'archived' && (
          <Button type="button" variant="outline" disabled={change.isPending} onClick={archive}>
            {t('opportunities:actions.archive')}
          </Button>
        )}
        <Button type="button" variant="outline" onClick={() => setHiding(true)}>
          {listing.hidden ? t('opportunities:actions.unhide') : t('opportunities:actions.hide')}
        </Button>
      </div>
      {problems.length > 0 && (
        <div role="alert" className="text-sm">
          <p className="font-medium text-destructive">{t('opportunities:actions.cannotPublish')}</p>
          <ul className="mt-1 list-disc ps-5">
            {problems.map((code) => (
              <li key={code}>{problemText(code)}</li>
            ))}
          </ul>
        </div>
      )}
      <HideDialog listing={listing} open={hiding} onOpenChange={setHiding} />
    </div>
  );
}
