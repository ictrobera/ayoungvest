import type { CommentDto } from '@ayoungvest/shared';
import { EllipsisIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import type { CommentTarget } from '../api';
import { useCommentActions, useReplies } from '../hooks';

import { CommentForm, MODE } from './CommentForm';
import { LikeButton } from './LikeButton';
import { MentionText } from './MentionText';

import { useSession } from '@/features/auth/useSession';
import { profilePath } from '@/features/profile/resolve-param';
import { reportFailed, useAlsoReport } from '@/features/reports/components/AlsoReport';
import { ModerationNotice } from '@/features/reports/components/ModerationNotice';
import { useReport } from '@/features/reports/components/ReportDialog';
import { errorMessage } from '@/shared/api/error-messages';
import { useFormat } from '@/shared/lib/useFormat';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';
import { showToast } from '@/shared/ui/toast';

// One comment and, for a top comment, its replies (PP1.8-S15, NET-07, TRS-02; D-352, D-366).
// - Deleted and removed comments keep their place as a short note, so replies stay readable.
// - A comment from someone the reader blocked (teammates on a project) is folded behind "Show
//   comment".
// - The author's menu: Edit comment, Delete comment. The post's author (or a project owner or
//   admin on an update, `canModerate`) can remove others' comments; the author is told. Reporting
//   comes with P1.11.
// - Top comments show their first replies; "View N more replies" loads the rest.

const PLACEHOLDER = {
  deleted: 'feed:comments.deleted',
  removed_by_post_author: 'feed:comments.removedByAuthor',
  removed_by_project_team: 'feed:comments.removedByTeam',
  removed_by_moderators: 'feed:comments.removedByModerators',
} as const;
type Confirm = 'author' | 'moderator';
const COMMENT = 'comment';
const AUTHOR: Confirm = 'author';
const MODERATOR: Confirm = 'moderator';
const DONE = { author: 'feed:comments.deletedToast', moderator: 'feed:comments.removedToast' };

export function CommentItem({
  comment,
  target,
  canModerate,
}: {
  comment: CommentDto;
  target: CommentTarget;
  canModerate: boolean;
}) {
  const { t } = useTranslation(['feed', 'common', 'errors']);
  const { formatRelative } = useFormat();
  const viewer = useSession().data?.user?.id;
  const actions = useCommentActions(target);
  const [shown, setShown] = useState(!comment.collapsed);
  const [editing, setEditing] = useState(false);
  const [replying, setReplying] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [allReplies, setAllReplies] = useState(false);
  const replies = useReplies(comment.id, allReplies);
  const live = comment.state === 'visible';
  const own = live && viewer === comment.author.id;
  const moderate = live && !own && canModerate;
  const reportable = live && !own && !!viewer;
  const report = useReport('comment', comment.id);
  const also = useAlsoReport('comment', comment.id, t('moderation:report.alsoComment'));
  const isTop = comment.parentId === null;
  const replyList = allReplies
    ? (replies.data?.pages.flatMap((p) => p.data) ?? comment.replies ?? [])
    : (comment.replies ?? []);
  const more = Math.max(comment.replyCount - replyList.length, 0);

  const remove = async (as: Confirm) => {
    setProblem(null);
    try {
      // Reported first: a removed comment can't be reported any more (D-497); a report error
      // never stops the removal.
      const failed =
        as === MODERATOR
          ? await also.send().then(
              () => null,
              (e: unknown) => e,
            )
          : null;
      await actions.remove.mutateAsync({ id: comment.id, as });
      if (failed) reportFailed(failed);
      setConfirm(null);
      void showToast((toast) => toast.success(t(DONE[as])));
    } catch (error) {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    }
  };

  return (
    <li className="flex flex-col gap-2">
      {comment.moderation && <ModerationNotice notice={comment.moderation} />}
      {comment.state !== 'visible' ? (
        <p className="text-sm text-muted-foreground">{t(PLACEHOLDER[comment.state])}</p>
      ) : !shown ? (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>{t('feed:comments.folded')}</span>
          <Button
            type="button"
            variant="link"
            className="min-h-6 p-0"
            onClick={() => setShown(true)}
          >
            {t('feed:comments.show')}
          </Button>
        </div>
      ) : (
        <div className="flex gap-3">
          <Avatar className="size-9 shrink-0">
            {comment.author.avatarUrl && <AvatarImage src={comment.author.avatarUrl} alt="" />}
            <AvatarFallback aria-hidden>
              {comment.author.displayName.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-x-2 text-sm">
              <Link to={profilePath(comment.author.id)} className="font-medium hover:underline">
                {comment.author.displayName}
              </Link>
              <time dateTime={comment.createdAt} className="text-muted-foreground">
                {formatRelative(new Date(comment.createdAt))}
              </time>
              {comment.editedAt && (
                <span className="text-muted-foreground">{t('feed:post.edited')}</span>
              )}
              {(own || moderate || reportable) && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="ml-auto"
                      aria-label={t('feed:comments.menu', { name: comment.author.displayName })}
                    >
                      <EllipsisIcon aria-hidden />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {own && (
                      <>
                        <DropdownMenuItem onSelect={() => setEditing(true)}>
                          {t('feed:editComment')}
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setConfirm(AUTHOR)}>
                          {t('feed:deleteComment')}
                        </DropdownMenuItem>
                      </>
                    )}
                    {moderate && (
                      <DropdownMenuItem onSelect={() => setConfirm(MODERATOR)}>
                        {t('feed:comments.remove')}
                      </DropdownMenuItem>
                    )}
                    {reportable && report.item}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
            {editing ? (
              <CommentForm
                mode={MODE.edit}
                initial={comment.body}
                onSend={async (body) => {
                  const saved = await actions.edit.mutateAsync({ id: comment.id, body });
                  setEditing(false);
                  return saved;
                }}
                onCancel={() => setEditing(false)}
              />
            ) : (
              <MentionText body={comment.body} />
            )}
            {!editing && (
              <LikeButton
                type={COMMENT}
                id={comment.id}
                liked={comment.likedByMe}
                count={comment.likeCount}
              />
            )}
            {isTop && !editing && (
              <Button
                type="button"
                variant="link"
                className="min-h-6 self-start p-0 text-sm"
                aria-expanded={replying}
                onClick={() => setReplying((open) => !open)}
              >
                {t('feed:comments.reply')}
              </Button>
            )}
          </div>
        </div>
      )}

      {isTop && (replyList.length > 0 || replying || more > 0) && (
        <ul className="ml-12 flex flex-col gap-3 border-l pl-3">
          {replyList.map((reply) => (
            <CommentItem key={reply.id} comment={reply} target={target} canModerate={canModerate} />
          ))}
          {more > 0 && (!allReplies || replies.hasNextPage) && (
            <li>
              <Button
                type="button"
                variant="link"
                className="min-h-6 p-0 text-sm"
                disabled={replies.isFetching}
                onClick={() => (allReplies ? void replies.fetchNextPage() : setAllReplies(true))}
              >
                {t('feed:comments.viewReplies', { count: more })}
              </Button>
            </li>
          )}
          {replying && (
            <li>
              <CommentForm
                mode={MODE.reply}
                onSend={(body) => actions.create.mutateAsync({ body, parentId: comment.id })}
                onCancel={() => setReplying(false)}
              />
            </li>
          )}
        </ul>
      )}

      {confirm && (
        <Dialog open onOpenChange={(next) => !next && setConfirm(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {t(confirm === AUTHOR ? 'feed:comments.deleteTitle' : 'feed:comments.removeTitle')}
              </DialogTitle>
              <DialogDescription>
                {t(confirm === AUTHOR ? 'feed:comments.deleteText' : 'feed:comments.removeText')}
              </DialogDescription>
            </DialogHeader>
            {confirm === MODERATOR && also.field}
            <div role="alert" className="text-sm text-destructive empty:hidden">
              {problem}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setConfirm(null)}>
                {t('common:actions.cancel')}
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={actions.remove.isPending || (confirm === MODERATOR && also.incomplete)}
                onClick={() => void remove(confirm)}
              >
                {t(confirm === AUTHOR ? 'feed:deleteComment' : 'feed:comments.removeConfirm')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {report.dialog}
    </li>
  );
}
