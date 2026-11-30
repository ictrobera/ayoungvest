import { LockIcon } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router';

import { PostCard } from '../components/PostCard';
import { usePost } from '../hooks';

import { signInPath } from '@/features/auth/next-path';
import { useSession } from '@/features/auth/useSession';
import { personName } from '@/features/profile/components/PersonLink';
import { isApiError } from '@/shared/api/api-error';
import { NotFoundPage } from '@/shared/components/NotFoundPage';
import { PageMeta } from '@/shared/components/PageMeta';
import type { SkeletonVariant } from '@/shared/components/states/LoadingSkeleton';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { buttonVariants } from '@/shared/ui/button';

// /posts/:id (PP1.8-S17, NET-05, NET-07): one post with its comments open. Posts are for members:
// a visitor gets the same sign-in prompt whether the post exists or not (nothing about it is
// shown), and comes back here after signing in. A member gets "Page not found" for a post they
// can't see. Never indexed.

const DETAIL: SkeletonVariant = 'detail';

function useNoIndex() {
  useEffect(() => {
    const tag = document.createElement('meta');
    tag.name = 'robots';
    tag.content = 'noindex';
    document.head.append(tag);
    return () => tag.remove();
  }, []);
}

function SignInPrompt() {
  const { t } = useTranslation(['feed', 'auth']);
  const { pathname } = useLocation();
  return (
    <section className="mx-auto flex max-w-md flex-col items-center gap-2 px-4 py-12 text-center">
      <PageMeta title={t('feed:page.signInTitle')} />
      <LockIcon aria-hidden className="mb-2 size-10 text-muted-foreground" />
      <h1 className="text-xl font-semibold">{t('feed:page.signInTitle')}</h1>
      <p className="text-sm text-muted-foreground">{t('feed:page.signInText')}</p>
      <Link to={signInPath(pathname)} className={buttonVariants({ className: 'mt-4' })}>
        {t('auth:signIn.submit')}
      </Link>
    </section>
  );
}

export function PostPage() {
  const { t } = useTranslation(['feed']);
  const { id = '' } = useParams();
  const session = useSession();
  const viewer = session.data?.user ?? null;
  const post = usePost(id, viewer !== null);
  useNoIndex();

  if (session.isPending) return null;
  if (!viewer) return <SignInPrompt />;
  if (isApiError(post.error) && post.error.status === 404) return <NotFoundPage />;
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-4 py-6">
      <QueryBoundary query={post} skeleton={DETAIL}>
        {(data) => (
          <>
            <PageMeta title={t('feed:page.postTitle', { name: personName(data.author, t) })} />
            <h1 className="sr-only">
              {t('feed:page.postTitle', { name: personName(data.author, t) })}
            </h1>
            <PostCard post={data} commentsOpen />
          </>
        )}
      </QueryBoundary>
    </section>
  );
}
