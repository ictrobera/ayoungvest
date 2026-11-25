import type { CurationOpportunityDto } from '@ayoungvest/shared';
import { CHECK_METHODS } from '@ayoungvest/shared/vocab';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ShieldCheckIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { unverifyListing, verifyListing } from '../api';

import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { useFormat } from '@/shared/lib/useFormat';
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
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group';
import { Textarea } from '@/shared/ui/textarea';
import { showToast } from '@/shared/ui/toast';

// Verification on the listing's page (PP1.10-S09b; OPP-01; D-422): any curator or admin verifies with
// how they checked it and a short note (kept; the latest date shows on the listing), or removes
// the label with a reason. With the second-curator rule on, the person who created or last edited
// the listing is told another curator must verify it.

const NOTE_MIN = 5;
const NOTE_MAX = 500;
type Mode = 'verify' | 'unverify' | null;

export function VerificationActions({ listing }: { listing: CurationOpportunityDto }) {
  const { t } = useTranslation(['opportunities', 'vocab', 'errors']);
  const { formatDate } = useFormat();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<Mode>(null);
  const [method, setMethod] = useState<string>(CHECK_METHODS[0]);
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const verified = listing.verificationStatus === 'verified';
  const close = () => {
    setMode(null);
    setNote('');
    setProblem(null);
  };
  const save = useMutation({
    mutationFn: () =>
      mode === 'verify'
        ? verifyListing(listing.id, { method, note: note.trim() })
        : unverifyListing(listing.id, note.trim()),
    onSuccess: (data) => {
      queryClient.setQueryData(keys.admin.curationListing(listing.id), data);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'curation'] });
      void showToast((toast) =>
        toast.success(
          mode === 'verify' ? t('opportunities:verify.done') : t('opportunities:verify.removed'),
        ),
      );
      close();
    },
    onError: (error) => {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    },
  });
  const openVerify = () => setMode('verify');
  const openUnverify = () => setMode('unverify');

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border p-4">
      <p className="flex min-w-0 flex-1 items-center gap-1.5 text-sm">
        {verified && listing.verifiedAt ? (
          <>
            <ShieldCheckIcon aria-hidden className="size-4 text-primary" />
            {t('opportunities:labels.verified', { date: formatDate(new Date(listing.verifiedAt)) })}
          </>
        ) : (
          t('opportunities:verify.notYet')
        )}
      </p>
      <Button type="button" variant="outline" onClick={openVerify}>
        {verified ? t('opportunities:verify.again') : t('opportunities:verify.verify')}
      </Button>
      {verified && (
        <Button type="button" variant="outline" onClick={openUnverify}>
          {t('opportunities:verify.unverify')}
        </Button>
      )}
      <Dialog open={mode !== null} onOpenChange={(open) => !open && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {mode === 'verify'
                ? t('opportunities:verify.title')
                : t('opportunities:verify.unverifyTitle')}
            </DialogTitle>
            <DialogDescription>
              {mode === 'verify'
                ? t('opportunities:verify.text')
                : t('opportunities:verify.unverifyText')}
            </DialogDescription>
          </DialogHeader>
          {mode === 'verify' && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">
                {t('opportunities:verify.method')}
              </legend>
              <RadioGroup value={method} onValueChange={setMethod}>
                {CHECK_METHODS.map((code) => (
                  <div key={code} className="flex min-h-11 items-center gap-3">
                    <RadioGroupItem id={`method-${code}`} value={code} />
                    <Label htmlFor={`method-${code}`}>{t(`vocab:checkMethods.${code}`)}</Label>
                  </div>
                ))}
              </RadioGroup>
            </fieldset>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="verify-note">
              {mode === 'verify'
                ? t('opportunities:verify.note')
                : t('opportunities:actions.reason')}
            </Label>
            <Textarea
              id="verify-note"
              rows={3}
              maxLength={NOTE_MAX}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
          {problem && (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              disabled={save.isPending || note.trim().length < NOTE_MIN}
              onClick={() => save.mutate()}
            >
              {mode === 'verify'
                ? t('opportunities:verify.verify')
                : t('opportunities:verify.unverify')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
