import type { ActivityItemDto } from '@ayoungvest/shared';
import { ActivityIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';

import { signInPath } from '@/features/auth/next-path';
import { useSession } from '@/features/auth/useSession';
import { MentionText } from '@/features/feed/components/MentionText';
import { PostCard } from '@/features/feed/components/PostCard';
import { UpdateCard } from '@/features/feed/components/UpdateCard';
import { useActivity } from '@/features/feed/hooks';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';
import { Button, buttonVariants } from '@/shared/ui/button';

// A profile's Activity tab (PP1.8-S21, PRF-05): the member's posts, project updates and comments,
// newest first, 20 at a time, leaving out what the reader may not see (the server decides). A
// comment shows its text and links to what it was on. Activity is for members: a visitor gets a
// sign-in line. Empty, it uses the approved messages (empty-states rows 3 and 4).

type CommentItem = Extract<ActivityItemDto, { kind: 'comment' }>;
const keyOf = (item: ActivityItemDto) =>
  item.kind === 'post' ? item.post.id : item.kind === 'update' ? item.update.id : item.comment.id;

function CommentEntry({ item }: { item: CommentItem }) {
  const { t } = useTranslation(['profile']);
  const { formatRelative } = useFormat();
  const onPost = item.href.startsWith('/posts/');
  return (
    <article className="flex flex-col gap-2 rounded-lg border p-4">
      <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
        <Link
          to={item.href}
          className="inline-flex min-h-6 items-center font-medium hover:underline"
        >
          {t(onPost ? 'profile:activity.commentOnPost' : 'profile:activity.commentOnUpdate')}
        </Link>
        <time dateTime={item.comment.createdAt}>
          {formatRelative(new Date(item.comment.createdAt))}
        </time>
      </p>
      <MentionText body={item.comment.body} />
    </article>
  );
}

export function ActivityTab({ userId, own }: { userId: string; own: boolean }) {
  const { t } = useTranslation(['profile', 'auth', 'common']);
  const { pathname } = useLocation();
  const signedIn = Boolean(useSession().data?.user);
  const activity = useActivity(userId, signedIn);

  if (!signedIn) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm text-muted-foreground">{t('profile:activity.signIn')}</p>
        <Link to={signInPath(pathname)} className={buttonVariants({ variant: 'outline' })}>
          {t('auth:signIn.submit')}
        </Link>
      </div>
    );
  }
  return (
    <QueryBoundary
      query={activity}
      isEmpty={(data) => data.pages.every((p) => p.data.length === 0)}
      empty={{
        icon: ActivityIcon,
        title: t(own ? 'profile:empty.ownActivity.title' : 'profile:empty.activity.title'),
        description: t(own ? 'profile:empty.ownActivity.text' : 'profile:empty.activity.text'),
      }}
    >
      {(data) => (
        <div className="flex flex-col gap-4">
          <ul className="flex flex-col gap-4">
            {data.pages
              .flatMap((p) => p.data)
              .map((item) => (
                <li key={keyOf(item)}>
                  {item.kind === 'post' ? (
                    <PostCard post={item.post} />
                  ) : item.kind === 'update' ? (
                    <UpdateCard update={item.update} />
                  ) : (
                    <CommentEntry item={item} />
                  )}
                </li>
              ))}
          </ul>
          {activity.hasNextPage && (
            <Button
              type="button"
              variant="outline"
              className="self-center"
              disabled={activity.isFetchingNextPage}
              onClick={() => void activity.fetchNextPage()}
            >
              {t('common:actions.showMore')}
            </Button>
          )}
        </div>
      )}
    </QueryBoundary>
  );
}
