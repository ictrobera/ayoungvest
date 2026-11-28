import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { IpBlockDialog } from './IpBlockDialog';

import { listBlocks } from '@/features/admin/moderation/api';
import { SearchRestrictionDialog } from '@/features/admin/moderation/components/SearchRestrictionDialog';
import { keys } from '@/shared/api/keys';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';
import { Button } from '@/shared/ui/button';

// What is in force (PP1.11-S09c, D-509): IP blocks and account search restrictions, each with its
// end, reason and "Lift" (with a reason).

type Lifting = { ipHash: string } | { userId: string } | null;

export function InForce() {
  const { t } = useTranslation('admin');
  const { formatDate, formatTime } = useFormat();
  const [lifting, setLifting] = useState<Lifting>(null);
  const query = useQuery({ queryKey: keys.admin.searchBlocks(), queryFn: listBlocks });
  const when = (iso: string) => {
    const date = new Date(iso);
    return `${formatDate(date)} ${formatTime(date)}`;
  };
  return (
    <section aria-labelledby="in-force" className="flex flex-col gap-2">
      <h2 id="in-force" className="text-lg font-semibold">
        {t('admin:searchAbuse.inForce')}
      </h2>
      <QueryBoundary query={query}>
        {(blocks) =>
          blocks.ipBlocks.length + blocks.restrictions.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('admin:searchAbuse.noneInForce')}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {blocks.ipBlocks.map((b) => (
                <li
                  key={b.ipHash}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border p-3"
                >
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">
                      {t('admin:searchAbuse.visitor', { code: b.ipHash.slice(0, 8) })}
                    </span>
                    <span className="block text-sm text-muted-foreground">
                      {t('admin:searchAbuse.until', { time: when(b.until) })} · {b.reason}
                    </span>
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setLifting({ ipHash: b.ipHash })}
                  >
                    {t('admin:searchAbuse.lift')}
                  </Button>
                </li>
              ))}
              {blocks.restrictions.map((r) => (
                <li
                  key={r.userId}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border p-3"
                >
                  <span className="min-w-0 flex-1">
                    <Link to={`/admin/users/${r.userId}`} className="font-medium hover:underline">
                      {r.displayName ?? t('admin:searchAbuse.account')}
                    </Link>
                    <span className="block text-sm text-muted-foreground">
                      {t('admin:searchAbuse.until', { time: when(r.until) })} · {r.reason}
                    </span>
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setLifting({ userId: r.userId })}
                  >
                    {t('admin:searchAbuse.lift')}
                  </Button>
                </li>
              ))}
            </ul>
          )
        }
      </QueryBoundary>
      {lifting && 'ipHash' in lifting && (
        <IpBlockDialog ipHash={lifting.ipHash} lift onClose={() => setLifting(null)} />
      )}
      {lifting && 'userId' in lifting && (
        <SearchRestrictionDialog
          userId={lifting.userId}
          restricted
          onClose={() => setLifting(null)}
        />
      )}
    </section>
  );
}
