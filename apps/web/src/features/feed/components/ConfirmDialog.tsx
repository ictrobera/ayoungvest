import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { errorMessage } from '@/shared/api/error-messages';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { showToast } from '@/shared/ui/toast';

// A confirmation for a destructive action (PP1.8-S20): says what happens, and its button names
// the item ("Delete update", action-labels §8). Errors show in the dialog; success shows `done`.

export function ConfirmDialog({
  title,
  text,
  confirm,
  done,
  run,
  onClose,
  extra,
  waiting = false,
}: {
  title: string;
  text: string;
  confirm: string;
  done: string;
  run: () => Promise<unknown>;
  onClose: () => void;
  /** More fields under the text (PP1.11-S07b: "Also report"). */
  extra?: React.ReactNode;
  /** The confirm button waits (e.g. a reason is still missing). */
  waiting?: boolean;
}) {
  const { t } = useTranslation(['common', 'errors']);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await run();
      void showToast((toast) => toast.success(done));
      onClose();
    } catch (error) {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{text}</DialogDescription>
        </DialogHeader>
        {extra}
        <div role="alert" className="text-sm text-destructive empty:hidden">
          {problem}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={busy || waiting}
            onClick={() => void go()}
          >
            {confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
