import type { CommentTargetType } from '@ayoungvest/shared';
import { MessageCircleIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { CommentThread } from './CommentThread';
import { LikeButton } from './LikeButton';

import { useFormat } from '@/shared/lib/useFormat';
import { Button } from '@/shared/ui/button';

// Under a post or an update (PP1.8-S17, NET-07): Like, and Comment with the count, which opens the
// comments. A feed page doesn't load every thread; the post page opens it at once.

export function ItemActions({
  type,
  id,
  liked,
  likeCount,
  commentCount,
  canModerate,
  commentsOpen = false,
}: {
  type: CommentTargetType;
  id: string;
  liked: boolean;
  likeCount: number;
  commentCount: number;
  canModerate: boolean;
  commentsOpen?: boolean;
}) {
  const { t } = useTranslation(['feed']);
  const { formatNumber } = useFormat();
  const [open, setOpen] = useState(commentsOpen);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1">
        <LikeButton type={type} id={id} liked={liked} count={likeCount} />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          <MessageCircleIcon aria-hidden />
          {commentCount > 0
            ? t('feed:comments.count', {
                count: commentCount,
                formatted: formatNumber(commentCount),
              })
            : t('feed:comment')}
        </Button>
      </div>
      {open && (
        <CommentThread target={{ targetType: type, targetId: id }} canModerate={canModerate} />
      )}
    </div>
  );
}
