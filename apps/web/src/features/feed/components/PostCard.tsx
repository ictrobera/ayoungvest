import type { PostDto } from '@ayoungvest/shared';
import { EllipsisIcon, PencilIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { DeletePostDialog } from './DeletePostDialog';
import { EditPostDialog } from './EditPostDialog';
import { ItemActions } from './ItemActions';
import { LinkCard } from './LinkCard';
import { MediaGrid } from './MediaGrid';
import { MentionText } from './MentionText';

import { postPath } from '@/app/routes';
import { useSession } from '@/features/auth/useSession';
import { profilePath } from '@/features/profile/resolve-param';
import { ModerationNotice } from '@/features/reports/components/ModerationNotice';
import { useReport } from '@/features/reports/components/ReportDialog';
import { useFormat } from '@/shared/lib/useFormat';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';

// A post wherever it appears (PP1.8-S14, NET-05, NET-07, NET-14): the author, when (and "Edited"),
// the category (the time links to the post page), the text with mentions linking to profiles, link cards and images. The author's
// menu has Edit and Delete; everyone else signed in gets Report (PP1.11-S07a). Like and comments are
// under the card (`ItemActions`).

const LONG = 'long';
const POST = 'post';
const EDIT = 'edit';
const DELETE = 'delete';

export function PostCard({
  post,
  commentsOpen = false,
}: {
  post: PostDto;
  /** The post page opens the comments at once. */
  commentsOpen?: boolean;
}) {
  const { t } = useTranslation(['feed', 'vocab', 'common']);
  const { formatRelative, formatDate } = useFormat();
  const viewer = useSession().data?.user?.id;
  const [open, setOpen] = useState<'edit' | 'delete' | null>(null);
  const created = new Date(post.createdAt);
  const author = post.author;
  const report = useReport('post', post.id);

  return (
    <article
      className="flex flex-col gap-3 rounded-lg border p-4"
      aria-labelledby={`post-${post.id}`}
    >
      {post.moderation && <ModerationNotice notice={post.moderation} />}
      <header className="flex items-start gap-3">
        <Avatar className="size-11 shrink-0">
          {author.avatarUrl && <AvatarImage src={author.avatarUrl} alt="" />}
          <AvatarFallback aria-hidden>{author.displayName.charAt(0).toUpperCase()}</AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-1 flex-col">
          <Link
            id={`post-${post.id}`}
            to={profilePath(author.id)}
            className="font-medium break-words hover:underline"
          >
            {author.displayName}
          </Link>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
            <Link
              to={postPath(post.id)}
              className="inline-flex min-h-6 items-center hover:underline"
            >
              <time dateTime={post.createdAt} title={formatDate(created, LONG)}>
                {formatRelative(created)}
              </time>
            </Link>
            {post.editedAt && <span>{t('feed:post.edited')}</span>}
          </p>
        </div>
        <Badge variant="secondary">{t(`vocab:postCategories.${post.category}`)}</Badge>
        {viewer && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="icon" aria-label={t('feed:post.menu')}>
                <EllipsisIcon aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {viewer === author.id ? (
                <>
                  <DropdownMenuItem onSelect={() => setOpen(EDIT)}>
                    <PencilIcon aria-hidden />
                    {t('common:actions.edit')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setOpen(DELETE)}>
                    <Trash2Icon aria-hidden />
                    {t('common:actions.delete')}
                  </DropdownMenuItem>
                </>
              ) : (
                report.item
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </header>

      <MentionText body={post.body} />

      {post.links.length > 0 && (
        <ul className="flex flex-col gap-2">
          {post.links.map((link) => (
            <li key={link.url}>
              <LinkCard link={link} />
            </li>
          ))}
        </ul>
      )}
      <MediaGrid media={post.media} />
      <ItemActions
        type={POST}
        id={post.id}
        liked={post.likedByMe}
        likeCount={post.likeCount}
        commentCount={post.commentCount}
        canModerate={viewer === author.id}
        commentsOpen={commentsOpen}
      />

      {open === EDIT && <EditPostDialog post={post} onClose={() => setOpen(null)} />}
      {open === DELETE && <DeletePostDialog postId={post.id} onClose={() => setOpen(null)} />}
      {report.dialog}
    </article>
  );
}
