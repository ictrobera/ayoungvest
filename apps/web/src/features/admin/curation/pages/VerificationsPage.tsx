import type { VerificationRowDto } from '@ayoungvest/shared';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ShieldCheckIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';

import { listVerifications, spotCheck } from '../api';

import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { Label } from '@/shared/ui/label';
import { SELECT_TRIGGER_CLASS } from '@/shared/ui/select-trigger-class';
import { Textarea } from '@/shared/ui/textarea';
import { showToast } from '@/shared/ui/toast';

// /admin/opportunities/verifications (PP1.10-S09c; OPP-01, TRS-06; D-422): admins see every
// verification, newest first, by curator if chosen: the listing, who checked it, how, their note and
// any spot check. A spot check (pass or fail, with an optional note) replaces an earlier one and is
// audited. Curators get no such page.

function SpotCheckDialog({ row, onClose }: { row: VerificationRowDto; onClose: () => void }) {
  const { t } = useTranslation(['opportunities', 'errors']);
  const queryClient = useQueryClient();
  const [note, setNote] = useState('');
  const check = useMutation({
    mutationFn: (result: 'pass' | 'fail') =>
      spotCheck(row.id, { result, ...(note.trim() ? { note: note.trim() } : {}) }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'verifications'] });
      void showToast((toast) => toast.success(t('opportunities:spotCheck.done')));
      onClose();
    },
    onError: (error) => {
      const { key, values } = errorMessage(error);
      void showToast((toast) => toast.error(t(key, values ?? {})));
    },
  });
  const pass = () => check.mutate('pass');
  const fail = () => check.mutate('fail');
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('opportunities:spotCheck.title')}</DialogTitle>
          <DialogDescription>
            {t('opportunities:spotCheck.text', { title: row.opportunity.title })}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="spot-note">{t('opportunities:spotCheck.note')}</Label>
          <Textarea
            id="spot-note"
            rows={2}
            maxLength={500}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" disabled={check.isPending} onClick={fail}>
            {t('opportunities:spotCheck.fail')}
          </Button>
          <Button type="button" disabled={check.isPending} onClick={pass}>
            {t('opportunities:spotCheck.pass')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function VerificationsPage() {
  const { t } = useTranslation(['opportunities', 'vocab', 'admin']);
  const { formatDate } = useFormat();
  const [params, setParams] = useSearchParams();
  const curatorId = params.get('curatorId') ?? '';
  const [checking, setChecking] = useState<VerificationRowDto | null>(null);
  const query = useInfiniteQuery({
    queryKey: keys.admin.verifications(curatorId),
    queryFn: ({ pageParam }) => listVerifications(curatorId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const rows = query.data?.pages.flatMap((p) => p.data) ?? [];
  const curators = [...new Map(rows.map((r) => [r.curator.id, r.curator])).values()];
  const choose = (id: string) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (id) next.set('curatorId', id);
      else next.delete('curatorId');
      return next;
    });

  return (
    <section className="mx-auto w-full max-w-4xl">
      <PageMeta title={t('admin:nav.verifications')} />
      <h1 className="text-2xl font-semibold tracking-tight">{t('admin:nav.verifications')}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t('opportunities:spotCheck.intro')}</p>
      <div className="mt-6 flex max-w-xs flex-col gap-1.5">
        <Label htmlFor="verifications-curator">{t('opportunities:spotCheck.curator')}</Label>
        <select
          id="verifications-curator"
          value={curatorId}
          onChange={(event) => choose(event.target.value)}
          data-size="default"
          className={`${SELECT_TRIGGER_CLASS} w-full bg-background`}
        >
          <option value="">{t('opportunities:spotCheck.everyone')}</option>
          {curators.map((c) => (
            <option key={c.id} value={c.id}>
              {c.displayName ?? t('opportunities:spotCheck.noName')}
            </option>
          ))}
        </select>
      </div>
      <div className="mt-6">
        <QueryBoundary
          query={query}
          isEmpty={(data) => data.pages.every((p) => p.data.length === 0)}
          empty={{
            icon: ShieldCheckIcon,
            title: t('opportunities:spotCheck.emptyTitle'),
            description: t('opportunities:spotCheck.emptyText'),
          }}
        >
          {() => (
            <>
              <ul className="flex flex-col divide-y rounded-md border">
                {rows.map((row) => (
                  <li
                    key={row.id}
                    className="flex flex-wrap items-start justify-between gap-3 px-4 py-3"
                  >
                    <span className="flex min-w-0 flex-col gap-1">
                      <Link
                        to={`/admin/opportunities/${row.opportunity.id}`}
                        className="font-medium break-words hover:underline"
                      >
                        {row.opportunity.title}
                      </Link>
                      <span className="text-sm text-muted-foreground">
                        {t('opportunities:spotCheck.by', {
                          name: row.curator.displayName ?? t('opportunities:spotCheck.noName'),
                          date: formatDate(new Date(row.createdAt)),
                          method: t(`vocab:checkMethods.${row.method}`),
                        })}
                      </span>
                      <span className="text-sm break-words">{row.note}</span>
                      {row.spotCheck && (
                        <Badge
                          variant={row.spotCheck.result === 'pass' ? 'secondary' : 'destructive'}
                        >
                          {t(`opportunities:spotCheck.result.${row.spotCheck.result}`, {
                            date: formatDate(new Date(row.spotCheck.at)),
                          })}
                        </Badge>
                      )}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setChecking(row)}
                    >
                      {t('opportunities:spotCheck.action')}
                    </Button>
                  </li>
                ))}
              </ul>
              {query.hasNextPage && (
                <Button
                  variant="outline"
                  className="mt-4"
                  disabled={query.isFetchingNextPage}
                  onClick={() => void query.fetchNextPage()}
                >
                  {t('admin:users.loadMore')}
                </Button>
              )}
            </>
          )}
        </QueryBoundary>
      </div>
      {checking && <SpotCheckDialog row={checking} onClose={() => setChecking(null)} />}
    </section>
  );
}
