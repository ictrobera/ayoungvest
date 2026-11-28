import { useQuery } from '@tanstack/react-query';
import { HistoryIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { listRevisions } from '../api';

import { keys } from '@/shared/api/keys';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog';

// Earlier versions of a post, update or comment (PP1.11-S08b, D-501): loaded only when opened,
// since each read is audited (P1.8). Newest first.

export function RevisionsDialog({ href }: { href: string }) {
  const { t } = useTranslation('admin');
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" className="self-start" onClick={() => setOpen(true)}>
        <HistoryIcon aria-hidden />
        {t('admin:moderation.case.earlier')}
      </Button>
      {open && <Versions href={href} onClose={() => setOpen(false)} />}
    </>
  );
}

function Versions({ href, onClose }: { href: string; onClose: () => void }) {
  const { t } = useTranslation('admin');
  const { formatDate, formatTime } = useFormat();
  const query = useQuery({
    queryKey: keys.admin.revisions(href),
    queryFn: () => listRevisions(href),
  });
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent aria-describedby={undefined} className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('admin:moderation.case.earlier')}</DialogTitle>
        </DialogHeader>
        <QueryBoundary query={query}>
          {(versions) => (
            <ol className="flex flex-col gap-3">
              {[...versions].reverse().map((v) => {
                const at = new Date(v.createdAt);
                return (
                  <li key={v.id} className="flex flex-col gap-1 rounded-md border p-3">
                    <span className="text-xs text-muted-foreground">
                      {`${formatDate(at)} ${formatTime(at)}`}
                    </span>
                    <p className="text-sm break-words whitespace-pre-wrap">{v.body}</p>
                  </li>
                );
              })}
            </ol>
          )}
        </QueryBoundary>
      </DialogContent>
    </Dialog>
  );
}
