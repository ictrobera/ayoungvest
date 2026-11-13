import type { ProjectUpdateDto } from '@ayoungvest/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ItemActions } from './ItemActions';
import { MediaGrid } from './MediaGrid';
import { MentionText } from './MentionText';

import { projectPath } from '@/app/routes';
import { profilePath } from '@/features/profile/resolve-param';
import { useFormat } from '@/shared/lib/useFormat';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';

// A project update in the feed (PP1.8-S17, PRJ-08, D-353): the project, the author with their role
// on the team now ("Former team member" once they have left), when (and "Edited"), the text,
// images, Like and comments. A teammate in a block with the author sees it folded behind "Show
// update". Editing and removing updates are on the project's progress log (S09 of the plan).

const LONG = 'long';
const UPDATE = 'project_update';

export function UpdateCard({ update }: { update: ProjectUpdateDto }) {
  const { t } = useTranslation(['feed', 'projects']);
  const { formatRelative, formatDate } = useFormat();
  const [shown, setShown] = useState(!update.collapsed);
  const created = new Date(update.createdAt);
  const author = update.author;

  if (!shown) {
    return (
      <article className="flex flex-wrap items-center gap-2 rounded-lg border p-4 text-sm text-muted-foreground">
        <span>{t('feed:update.folded', { project: update.project.title })}</span>
        <Button type="button" variant="link" className="min-h-6 p-0" onClick={() => setShown(true)}>
          {t('feed:update.show')}
        </Button>
      </article>
    );
  }
  return (
    <article
      className="flex flex-col gap-3 rounded-lg border p-4"
      aria-labelledby={`update-${update.id}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{t('feed:update.label')}</Badge>
        <Link
          id={`update-${update.id}`}
          to={projectPath(update.project.id)}
          className="font-medium break-words hover:underline"
        >
          {update.project.title}
        </Link>
      </div>
      <header className="flex items-start gap-3">
        <Avatar className="size-11 shrink-0">
          {author.avatarUrl && <AvatarImage src={author.avatarUrl} alt="" />}
          <AvatarFallback aria-hidden>{author.displayName.charAt(0).toUpperCase()}</AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-1 flex-col">
          <Link to={profilePath(author.id)} className="font-medium break-words hover:underline">
            {author.displayName}
          </Link>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
            <span>
              {update.authorRole
                ? t(`projects:permissions.${update.authorRole}`)
                : t('feed:update.formerMember')}
            </span>
            <time dateTime={update.createdAt} title={formatDate(created, LONG)}>
              {formatRelative(created)}
            </time>
            {update.editedAt && <span>{t('feed:post.edited')}</span>}
          </p>
        </div>
      </header>
      <MentionText body={update.body} />
      <MediaGrid media={update.media} />
      <ItemActions
        type={UPDATE}
        id={update.id}
        liked={update.likedByMe}
        likeCount={update.likeCount}
        commentCount={update.commentCount}
        canModerate={false}
      />
    </article>
  );
}
