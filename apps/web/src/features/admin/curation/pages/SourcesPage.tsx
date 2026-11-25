import type { OpportunitySourceDto } from '@ayoungvest/shared';
import { useQuery } from '@tanstack/react-query';
import { GlobeIcon, PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { listSources } from '../api';
import { SourceDialog } from '../components/SourceDialog';

import { keys } from '@/shared/api/keys';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';

// /admin/opportunities/sources (PP1.10-S09a; C-6, LEG-05; D-422 A-3, A-9): curators and admins see
// every registered source with its domains, what its terms allow, when they were read and how many
// listings use it, and add or edit sources. Only "linking and a short summary" and "reusing the
// full text" let listings be published.

export function SourcesPage() {
  const { t } = useTranslation(['opportunities', 'admin']);
  const { formatDate } = useFormat();
  const sources = useQuery({ queryKey: keys.admin.sources(), queryFn: () => listSources() });
  const [editing, setEditing] = useState<OpportunitySourceDto | null>(null);
  const [adding, setAdding] = useState(false);
  const close = () => setEditing(null);
  return (
    <section className="mx-auto w-full max-w-4xl">
      <PageMeta title={t('admin:nav.sources')} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t('admin:nav.sources')}</h1>
        <Button type="button" onClick={() => setAdding(true)}>
          <PlusIcon aria-hidden />
          {t('opportunities:sources.add')}
        </Button>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{t('opportunities:sources.intro')}</p>
      <div className="mt-6">
        <QueryBoundary
          query={sources}
          isEmpty={(rows) => rows.length === 0}
          empty={{
            icon: GlobeIcon,
            title: t('opportunities:sources.emptyTitle'),
            description: t('opportunities:sources.emptyText'),
          }}
        >
          {(rows) => (
            <ul className="flex flex-col divide-y rounded-md border">
              {[...rows]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((s) => (
                  <li
                    key={s.id}
                    className="flex flex-wrap items-start justify-between gap-3 px-4 py-3"
                  >
                    <span className="flex min-w-0 flex-col gap-1">
                      <span className="font-medium break-words">{s.name}</span>
                      <span className="text-sm break-all text-muted-foreground">
                        {s.domains.join(', ')}
                      </span>
                      <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                        <Badge
                          variant={
                            s.permittedUse === 'link_and_summary' ||
                            s.permittedUse === 'full_text_permitted'
                              ? 'secondary'
                              : 'outline'
                          }
                        >
                          {t(`opportunities:sources.uses.${s.permittedUse}`)}
                        </Badge>
                        {s.termsCheckedAt &&
                          t('opportunities:sources.readOn', {
                            date: formatDate(new Date(`${s.termsCheckedAt}T12:00:00Z`)),
                          })}
                        <span>
                          {t('opportunities:sources.listings', { count: s.listingCount })}
                        </span>
                      </span>
                    </span>
                    <Button type="button" variant="outline" size="sm" onClick={() => setEditing(s)}>
                      {t('opportunities:sources.edit', { name: s.name })}
                    </Button>
                  </li>
                ))}
            </ul>
          )}
        </QueryBoundary>
      </div>
      <SourceDialog open={adding} onOpenChange={setAdding} onSaved={() => setAdding(false)} />
      {editing && (
        <SourceDialog
          key={editing.id}
          open
          onOpenChange={(open) => !open && close()}
          source={editing}
          onSaved={close}
        />
      )}
    </section>
  );
}
