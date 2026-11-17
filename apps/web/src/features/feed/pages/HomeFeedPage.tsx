import { NewspaperIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { Composer } from '../components/Composer';
import { EmptyFeedPicks } from '../components/EmptyFeedPicks';
import { PostCard } from '../components/PostCard';
import { UpdateCard } from '../components/UpdateCard';
import { useFeed } from '../hooks';

import { PageMeta } from '@/shared/components/PageMeta';
import type { SkeletonVariant } from '@/shared/components/states/LoadingSkeleton';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { Button } from '@/shared/ui/button';

// /home (PP1.8-S17, NET-05, NET-06, PERF-01): the composer, then posts by people the member follows
// (and their own) and updates of projects they follow or belong to, newest first, 20 at a time.
// More load as the end of the list scrolls into view, or with "Show more". Coming back to the tab
// loads the feed again. New members also see picks (S18) until they follow 5; an empty feed says what
// will appear.

const CARDS: SkeletonVariant = 'card';

export function HomeFeedPage() {
  const { t } = useTranslation(['feed', 'common']);
  const feed = useFeed();
  const endRef = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = feed;

  useEffect(() => {
    const end = endRef.current;
    if (!end || !hasNextPage || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && !isFetchingNextPage) void fetchNextPage();
    });
    observer.observe(end);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-6 py-6">
      <PageMeta title={t('common:nav.home')} />
      <h1 className="sr-only">{t('common:nav.home')}</h1>
      <Composer />
      <EmptyFeedPicks />
      <QueryBoundary
        query={feed}
        skeleton={CARDS}
        isEmpty={(data) => data.pages.every((p) => p.data.length === 0)}
        empty={{
          icon: NewspaperIcon,
          title: t('feed:empty.feed.title'),
          description: t('feed:empty.feed.text'),
        }}
      >
        {(data) => (
          <div className="flex flex-col gap-4">
            <ul className="flex flex-col gap-4" aria-label={t('feed:page.list')}>
              {data.pages
                .flatMap((p) => p.data)
                .map((item) => (
                  <li key={item.kind === 'post' ? item.post.id : item.update.id}>
                    {item.kind === 'post' ? (
                      <PostCard post={item.post} />
                    ) : (
                      <UpdateCard update={item.update} />
                    )}
                  </li>
                ))}
            </ul>
            <div ref={endRef} />
            {hasNextPage && (
              <Button
                type="button"
                variant="outline"
                className="self-center"
                disabled={isFetchingNextPage}
                onClick={() => void fetchNextPage()}
              >
                {t('common:actions.showMore')}
              </Button>
            )}
          </div>
        )}
      </QueryBoundary>
    </section>
  );
}
