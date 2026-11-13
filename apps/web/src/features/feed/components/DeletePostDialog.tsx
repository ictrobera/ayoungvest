import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useChangePost } from '../hooks';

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

// Deleting your own post (PP1.8-S14, NET-05): a confirmation that says what happens, with a
// button that names the item ("Delete post", action-labels §8).

const DELETED = 'feed:post.deleted';

export function DeletePostDialog({ postId, onClose }: { postId: string; onClose: () => void }) {
  const { t } = useTranslation(['feed', 'common', 'errors']);
  const { remove } = useChangePost();
  const [problem, setProblem] = useState<string | null>(null);

  const confirm = async () => {
    setProblem(null);
    try {
      await remove.mutateAsync(postId);
      void showToast((toast) => toast.success(t(DELETED)));
      onClose();
    } catch (error) {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    }
  };

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('feed:post.deleteTitle')}</DialogTitle>
          <DialogDescription>{t('feed:post.deleteText')}</DialogDescription>
        </DialogHeader>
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
            disabled={remove.isPending}
            onClick={() => void confirm()}
          >
            {t('feed:post.deleteConfirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
