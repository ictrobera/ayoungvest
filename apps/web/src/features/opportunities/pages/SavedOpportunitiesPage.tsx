import type { SavedOpportunityDto } from '@ayoungvest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookmarkIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { getSavedOpportunities, unsaveOpportunity } from '../api';
import { OpportunityCard } from '../components/OpportunityCard';

import { ROUTES } from '@/app/routes';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { Button, buttonVariants } from '@/shared/ui/button';
import { showToast } from '@/shared/ui/toast';

// Saved opportunities (PP1.10-S07b; OPP-06; D-422 A-8): the member's own bookmarks with the time
// left, the soonest confirmed deadline first, then rolling and unconfirmed ones, then closed ones,
// then those no longer available (which can still be removed). Private: only the member sees it.

type Row = SavedOpportunityDto;

const rank = (row: Row): [number, number] => {
  if (!row.available) return [3, 0];
  const { listing } = row;
  if (listing.status === 'closed') return [2, 0];
  const { at, unconfirmed } = listing.deadline;
  return at && !unconfirmed ? [0, Date.parse(at)] : [1, 0];
};
const order = (a: Row, b: Row) => {
  const [ga, ka] = rank(a);
  const [gb, kb] = rank(b);
  return ga - gb || ka - kb || Date.parse(b.savedAt) - Date.parse(a.savedAt);
};

function Unavailable({ id }: { id: string }) {
  const { t } = useTranslation(['opportunities', 'errors']);
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: () => unsaveOpportunity(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.opportunities.saved() }),
    onError: (error) => {
      const { key, values } = errorMessage(error);
      void showToast((toast) => toast.error(t(key, values ?? {})));
    },
  });
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed p-4">
      <p className="text-sm text-muted-foreground">{t('opportunities:savedPage.unavailable')}</p>
      <Button
        type="button"
        variant="outline"
        disabled={remove.isPending}
        onClick={() => remove.mutate()}
      >
        {t('opportunities:unsave')}
      </Button>
    </li>
  );
}

export function SavedOpportunitiesPage() {
  const { t } = useTranslation(['opportunities']);
  const query = useQuery({ queryKey: keys.opportunities.saved(), queryFn: getSavedOpportunities });
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <PageMeta title={t('opportunities:savedPage.title')} />
      <h1 className="text-2xl font-semibold tracking-tight">
        {t('opportunities:savedPage.title')}
      </h1>
      <QueryBoundary
        query={query}
        isEmpty={(rows) => rows.length === 0}
        empty={{
          icon: BookmarkIcon,
          title: t('opportunities:empty.saved.title'),
          description: t('opportunities:empty.saved.text'),
          action: (
            <Link to={ROUTES.opportunities} className={buttonVariants({ variant: 'outline' })}>
              {t('opportunities:explore')}
            </Link>
          ),
        }}
      >
        {(rows) => (
          <ul className="flex flex-col gap-3">
            {[...rows]
              .sort(order)
              .map((row) =>
                row.available ? (
                  <OpportunityCard key={row.id} listing={row.listing} />
                ) : (
                  <Unavailable key={row.id} id={row.id} />
                ),
              )}
          </ul>
        )}
      </QueryBoundary>
    </div>
  );
}
