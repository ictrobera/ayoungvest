import { parseMentions, renderSegments, type PostDto } from '@ayoungvest/shared';
import { EllipsisIcon, PencilIcon, Trash2Icon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { DeletePostDialog } from './DeletePostDialog';
import { EditPostDialog } from './EditPostDialog';
import { LinkCard } from './LinkCard';
import { MediaGrid } from './MediaGrid';

import { useSession } from '@/features/auth/useSession';
import { profilePath } from '@/features/profile/resolve-param';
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
// the category, the text with mentions linking to profiles, link cards and images. The author's
// menu has Edit and Delete. Report comes with P1.11 (no dead buttons). Comments and likes are
// added under the card in S07 of the plan (`children`).

/** Text and mention pieces, keyed by where each starts. Every token the server kept is shown (it
 * already turned the others into plain text). */
function keyedSegments(body: string) {
  const ids = new Set(parseMentions(body).map((m) => m.id));
  let at = 0;
  return renderSegments(body, ids).map((segment) => {
    const key = at;
    at += segment.kind === 'text' ? segment.text.length : segment.name.length + 1;
    return { ...segment, key };
  });
}

const LONG = 'long';
const EDIT = 'edit';
const DELETE = 'delete';

export function PostCard({ post, children }: { post: PostDto; children?: React.ReactNode }) {
  const { t } = useTranslation(['feed', 'vocab', 'common']);
  const { formatRelative, formatDate } = useFormat();
  const viewer = useSession().data?.user?.id;
  const [open, setOpen] = useState<'edit' | 'delete' | null>(null);
  const segments = useMemo(() => keyedSegments(post.body), [post.body]);
  const created = new Date(post.createdAt);
  const author = post.author;

  return (
    <article
      className="flex flex-col gap-3 rounded-lg border p-4"
      aria-labelledby={`post-${post.id}`}
    >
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
            <time dateTime={post.createdAt} title={formatDate(created, LONG)}>
              {formatRelative(created)}
            </time>
            {post.editedAt && <span>{t('feed:post.edited')}</span>}
          </p>
        </div>
        <Badge variant="secondary">{t(`vocab:postCategories.${post.category}`)}</Badge>
        {viewer === author.id && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="icon" aria-label={t('feed:post.menu')}>
                <EllipsisIcon aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setOpen(EDIT)}>
                <PencilIcon aria-hidden />
                {t('common:actions.edit')}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setOpen(DELETE)}>
                <Trash2Icon aria-hidden />
                {t('common:actions.delete')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </header>

      <p className="break-words whitespace-pre-wrap">
        {segments.map((segment) =>
          segment.kind === 'text' ? (
            <span key={segment.key}>{segment.text}</span>
          ) : (
            <Link
              key={segment.key}
              to={profilePath(segment.id)}
              className="font-medium text-primary hover:underline"
            >
              @{segment.name}
            </Link>
          ),
        )}
      </p>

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
      {children}

      {open === EDIT && <EditPostDialog post={post} onClose={() => setOpen(null)} />}
      {open === DELETE && <DeletePostDialog postId={post.id} onClose={() => setOpen(null)} />}
    </article>
  );
}
