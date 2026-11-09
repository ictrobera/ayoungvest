import { useInfiniteQuery } from '@tanstack/react-query';
import { InboxIcon, UsersIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { listConnections, listRequests, removeConnection, type Paged } from '../api';
import { PersonRow } from '../components/PersonRow';
import { RequestCard } from '../components/RequestCard';
import { useNetworkAction } from '../hooks';

import { useSession } from '@/features/auth/useSession';
import { keys } from '@/shared/api/keys';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';

// /network (PP1.5-S07, NET-01, NET-02, D-291): Connections (with Remove, after a confirmation)
// and Requests (received, then sent). The tab is in the URL (?tab=requests), so notification
// links open the right one. Following and Followers come in S08.

const TABS = ['connections', 'requests'] as const;
type Tab = (typeof TABS)[number];
const DIRECTIONS = ['incoming', 'outgoing'] as const;

function usePaged<T>(key: readonly unknown[], load: (cursor?: string) => Promise<Paged<T>>) {
  return useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => load(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

type Pager = {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => Promise<unknown>;
};

function More({ query }: { query: Pager }) {
  const { t } = useTranslation(['common']);
  if (!query.hasNextPage) return null;
  return (
    <Button
      variant="outline"
      className="self-start"
      disabled={query.isFetchingNextPage}
      onClick={() => void query.fetchNextPage()}
    >
      {t('common:actions.showMore')}
    </Button>
  );
}

function Connections({ userId }: { userId: string }) {
  const { t } = useTranslation(['network', 'common']);
  const query = usePaged(keys.network.connections(), (cursor) => listConnections(userId, cursor));
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const remove = useNetworkAction((id: string) => removeConnection(id));
  return (
    <QueryBoundary
      query={query}
      isEmpty={(data) => data.pages.every((p) => p.data.length === 0)}
      empty={{
        icon: UsersIcon,
        title: t('network:empty.connections.title'),
        description: t('network:empty.connections.text'),
      }}
    >
      {(data) => (
        <div className="flex flex-col gap-3">
          <ul className="flex flex-col gap-2">
            {data.pages
              .flatMap((p) => p.data)
              .map((m) => (
                <PersonRow key={m.id} member={m}>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setRemoving({ id: m.id, name: m.displayName })}
                  >
                    {t('network:removeConnection')}
                  </Button>
                </PersonRow>
              ))}
          </ul>
          <More query={query} />
          {removing && (
            <Dialog open onOpenChange={(open) => !open && setRemoving(null)}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t('network:removeTitle', { name: removing.name })}</DialogTitle>
                  <DialogDescription>
                    {t('network:removeText', { name: removing.name })}
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setRemoving(null)}>
                    {t('common:actions.cancel')}
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => {
                      remove.mutate(removing.id);
                      setRemoving(null);
                    }}
                  >
                    {t('network:removeConnection')}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>
      )}
    </QueryBoundary>
  );
}

function Requests({ direction }: { direction: 'incoming' | 'outgoing' }) {
  const { t } = useTranslation(['network']);
  const query = usePaged(keys.network.requests(direction), (cursor) =>
    listRequests(direction, cursor),
  );
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t(`network:requests.${direction}`)}</h2>
      <QueryBoundary
        query={query}
        isEmpty={(data) => data.pages.every((p) => p.data.length === 0)}
        empty={{
          icon: InboxIcon,
          title: t('network:empty.requests.title'),
          description: t(`network:empty.requests.${direction}`),
        }}
      >
        {(data) => (
          <>
            <ul className="flex flex-col gap-2">
              {data.pages
                .flatMap((p) => p.data)
                .map((r) => (
                  <RequestCard key={r.id} request={r} direction={direction} />
                ))}
            </ul>
            <More query={query} />
          </>
        )}
      </QueryBoundary>
    </section>
  );
}

export function NetworkPage() {
  const { t } = useTranslation(['network', 'common']);
  const userId = useSession().data?.user?.id;
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.find((name) => name === params.get('tab')) ?? 'connections';
  if (!userId) return null;
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4 py-6">
      <PageMeta title={t('common:nav.network')} />
      <h1 className="text-2xl font-semibold tracking-tight">{t('common:nav.network')}</h1>
      <Tabs value={tab} onValueChange={(next) => setParams({ tab: next }, { replace: true })}>
        <TabsList>
          {TABS.map((name) => (
            <TabsTrigger key={name} value={name}>
              {t(`network:tabs.${name}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={TABS[0]} className="mt-4">
          <Connections userId={userId} />
        </TabsContent>
        <TabsContent value={TABS[1]} className="mt-4 flex flex-col gap-8">
          {DIRECTIONS.map((direction) => (
            <Requests key={direction} direction={direction} />
          ))}
        </TabsContent>
      </Tabs>
    </section>
  );
}
