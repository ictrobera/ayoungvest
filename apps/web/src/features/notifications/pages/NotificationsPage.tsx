import { BellIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { NotificationItem } from '../components/NotificationItem';
import { useMarkSeen, useNotifications, useReadAll, useUndoReadAll } from '../hooks';

import { errorMessage } from '@/shared/api/error-messages';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';
import { Switch } from '@/shared/ui/switch';
import { showToast } from '@/shared/ui/toast';

// /notifications (PP1.4-S03, NOT-01, UI-03, D-c, A-4): opening it clears the bell badge (items
// stay unread until opened); "Mark all as read" applies at once, with "Undo" for 10 seconds.

const UNDO_MS = 10_000;

export function NotificationsPage() {
  const { t } = useTranslation(['notifications', 'common', 'errors']);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const query = useNotifications(unreadOnly);
  const seen = useMarkSeen();
  const readAll = useReadAll();
  const undo = useUndoReadAll();
  const { mutate: markSeen } = seen;
  useEffect(() => markSeen(), [markSeen]);

  const failed = (error: unknown) => {
    const { key, values } = errorMessage(error);
    void showToast((toast) => toast.error(t(key, values ?? {})));
  };
  const markAll = async () => {
    try {
      const { undoToken, count } = await readAll.mutateAsync();
      if (!undoToken) return;
      void showToast((toast) =>
        toast.success(t('notifications:markedAllRead', { count }), {
          duration: UNDO_MS,
          action: {
            label: t('notifications:undo'),
            onClick: () => undo.mutate(undoToken, { onError: failed }),
          },
        }),
      );
    } catch (error) {
      failed(error);
    }
  };

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-4 py-6">
      <PageMeta title={t('common:nav.notifications')} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t('common:nav.notifications')}</h1>
        <Button
          type="button"
          variant="outline"
          disabled={readAll.isPending}
          onClick={() => void markAll()}
        >
          {t('notifications:markAllRead')}
        </Button>
      </div>
      <div className="flex items-center gap-2">
        <Switch id="unread-only" checked={unreadOnly} onCheckedChange={setUnreadOnly} />
        <Label htmlFor="unread-only">{t('notifications:unreadOnly')}</Label>
      </div>
      <QueryBoundary
        query={query}
        isEmpty={(data) => data.pages.every((page) => page.data.length === 0)}
        empty={{
          icon: BellIcon,
          title: t('notifications:empty.title'),
          description: t('notifications:empty.text'),
        }}
      >
        {(data) => (
          <>
            <ul className="flex flex-col gap-1">
              {/* A group that moved can appear on two pages; show it once (R-3). */}
              {[...new Map(data.pages.flatMap((p) => p.data).map((n) => [n.id, n])).values()].map(
                (item) => (
                  <li key={item.id}>
                    <NotificationItem item={item} />
                  </li>
                ),
              )}
            </ul>
            {query.hasNextPage && (
              <Button
                variant="outline"
                className="self-start"
                disabled={query.isFetchingNextPage}
                onClick={() => void query.fetchNextPage()}
              >
                {t('common:actions.showMore')}
              </Button>
            )}
          </>
        )}
      </QueryBoundary>
    </section>
  );
}
