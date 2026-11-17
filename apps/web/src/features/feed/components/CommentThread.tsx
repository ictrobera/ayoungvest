import { useTranslation } from 'react-i18next';

import type { CommentTarget } from '../api';
import { useCommentActions, useComments } from '../hooks';

import { CommentForm, MODE } from './CommentForm';
import { CommentItem } from './CommentItem';

import { errorMessage } from '@/shared/api/error-messages';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';

// The comments under a post or an update (PP1.8-S15, NET-07): top comments oldest first, 20 at a
// time with "Show more comments", then the comment box. `canModerate`: the post's author, or a
// project owner or admin on an update (the server checks it again).

export function CommentThread({
  target,
  canModerate,
}: {
  target: CommentTarget;
  canModerate: boolean;
}) {
  const { t } = useTranslation(['feed', 'errors']);
  const comments = useComments(target);
  const actions = useCommentActions(target);
  const list = comments.data?.pages.flatMap((p) => p.data) ?? [];

  return (
    <section aria-label={t('feed:comments.title')} className="flex flex-col gap-3 border-t pt-3">
      {comments.isPending ? (
        <Skeleton className="h-12 w-full" />
      ) : comments.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {t(errorMessage(comments.error).key)}
        </p>
      ) : list.length === 0 ? (
        <div className="text-sm">
          <p className="font-medium">{t('feed:empty.comments.title')}</p>
          <p className="text-muted-foreground">{t('feed:empty.comments.text')}</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-4">
          {list.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              target={target}
              canModerate={canModerate}
            />
          ))}
        </ul>
      )}
      {comments.hasNextPage && (
        <Button
          type="button"
          variant="outline"
          className="self-start"
          disabled={comments.isFetchingNextPage}
          onClick={() => void comments.fetchNextPage()}
        >
          {t('feed:comments.showMore')}
        </Button>
      )}
      <CommentForm mode={MODE.comment} onSend={(body) => actions.create.mutateAsync({ body })} />
    </section>
  );
}
