import { ThumbsUpIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { setLike, type LikeTargetType } from '../api';

import { LikersDialog } from './LikersDialog';

import { VerifyEmailPrompt } from '@/features/auth/components/VerifyEmailPrompt';
import { errorMessage } from '@/shared/api/error-messages';
import { cn } from '@/shared/lib/cn';
import { useFormat } from '@/shared/lib/useFormat';
import { Button } from '@/shared/ui/button';
import { showToast } from '@/shared/ui/toast';

// Like and the like count (PP1.8-S16, NET-07, ACC-A-01): the button changes at once and goes back
// with a message if the server says no (offline, for example). Its accessible name says what it
// does: "Like" or "Remove like" (action-labels §7). The count opens who liked it.

export function LikeButton({
  type,
  id,
  liked,
  count,
}: {
  type: LikeTargetType;
  id: string;
  liked: boolean;
  count: number;
}) {
  const { t } = useTranslation(['feed', 'errors']);
  const { formatNumber } = useFormat();
  // What the member did here, until the item is loaded again.
  const [mine, setMine] = useState<{ liked: boolean; count: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const shown = mine ?? { liked, count };

  const toggle = async () => {
    const before = shown;
    const next = {
      liked: !before.liked,
      count: Math.max(before.count + (before.liked ? -1 : 1), 0),
    };
    setMine(next);
    setBusy(true);
    try {
      await setLike(type, id, next.liked);
    } catch (error) {
      setMine(before);
      const { key, values } = errorMessage(error);
      void showToast((toast) => toast.error(t(key, values ?? {})));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-1">
      <VerifyEmailPrompt>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          aria-label={t(shown.liked ? 'feed:removeLike' : 'feed:like')}
          onClick={() => void toggle()}
          className={cn(shown.liked && 'text-primary')}
        >
          <ThumbsUpIcon aria-hidden className={cn(shown.liked && 'fill-current')} />
          {t('feed:like')}
        </Button>
      </VerifyEmailPrompt>
      {shown.count > 0 && (
        <Button type="button" variant="link" size="sm" onClick={() => setListOpen(true)}>
          {t('feed:likes.count', { count: shown.count, formatted: formatNumber(shown.count) })}
        </Button>
      )}
      {listOpen && <LikersDialog type={type} id={id} onClose={() => setListOpen(false)} />}
    </div>
  );
}
