import type { FeaturedProjectDto } from '@ayoungvest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { StarIcon } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { projectPath, ROUTES } from '@/app/routes';
import { apiFetch } from '@/shared/api/client';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { showToast } from '@/shared/ui/toast';

// Admin "Featured projects" (PP1.8-S18, PRJ-14; D-355, D-360): the pins, newest first, with their
// review dates; a pin that no longer qualifies (not Public summary, hidden or opted out) is
// marked and left out of the picks. Pin by pasting a project link or ID; unpin with one button.
// The server checks everything (admins only, at most 10, Public summary, not opted out) and
// audits each change; pinning tells the owner.

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const path = (id: string) => `/admin/featured-projects/${encodeURIComponent(id)}`;
const PINNED = 'admin:featured.pinned';
const UNPINNED = 'admin:featured.unpinned';

export function FeaturedProjectsPage() {
  const { t } = useTranslation(['admin', 'errors']);
  const { formatDate } = useFormat();
  const inputId = useId();
  const queryClient = useQueryClient();
  const list = useQuery({
    queryKey: keys.admin.featured(),
    queryFn: () => apiFetch<FeaturedProjectDto[]>('/admin/featured-projects'),
  });
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const change = useMutation({
    mutationFn: ({ id, pin }: { id: string; pin: boolean }) =>
      apiFetch<unknown>(path(id), { method: pin ? 'PUT' : 'DELETE' }),
    onSuccess: (_data, { pin }) => {
      void showToast((toast) => toast.success(t(pin ? PINNED : UNPINNED)));
      return queryClient.invalidateQueries({ queryKey: keys.admin.featured() });
    },
  });

  const pin = async (event: FormEvent) => {
    event.preventDefault();
    setProblem(null);
    const id = UUID.exec(text)?.[0];
    if (!id) return setProblem(t('admin:featured.invalid'));
    try {
      await change.mutateAsync({ id: id.toLowerCase(), pin: true });
      setText('');
    } catch (error) {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    }
  };
  const unpin = (id: string) =>
    change.mutate(
      { id, pin: false },
      {
        onError: (error) => {
          const { key, values } = errorMessage(error);
          void showToast((toast) => toast.error(t(key, values ?? {})));
        },
      },
    );

  return (
    <section className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageMeta title={t('admin:featured.title')} />
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t('admin:featured.title')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('admin:featured.intro')}</p>
        <Link
          to={ROUTES.featuredCriteria}
          className="mt-1 inline-flex min-h-6 items-center text-sm underline underline-offset-4"
        >
          {t('admin:featured.criteria')}
        </Link>
      </div>
      <form noValidate onSubmit={(event) => void pin(event)} className="flex flex-col gap-2">
        <Label htmlFor={inputId}>{t('admin:featured.pinLabel')}</Label>
        <div className="flex flex-wrap gap-2">
          <Input
            id={inputId}
            value={text}
            onChange={(event) => setText(event.target.value)}
            className="min-w-0 flex-1"
            aria-invalid={problem !== null}
          />
          <Button type="submit" disabled={change.isPending}>
            {t('admin:featured.pin')}
          </Button>
        </div>
        <div role="alert" className="text-sm text-destructive empty:hidden">
          {problem}
        </div>
      </form>
      <QueryBoundary
        query={list}
        isEmpty={(rows) => rows.length === 0}
        empty={{ icon: StarIcon, title: t('admin:featured.empty') }}
      >
        {(rows) => (
          <ul className="flex flex-col gap-2">
            {rows.map((row) => (
              <li
                key={row.projectId}
                className="flex flex-wrap items-center gap-3 rounded-md border p-3"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <Link to={projectPath(row.projectId)} className="font-medium hover:underline">
                    {row.title}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {t('admin:featured.dates', {
                      pinned: formatDate(new Date(row.pinnedAt)),
                      review: formatDate(new Date(row.reviewAt)),
                    })}
                  </p>
                  {!row.eligible && (
                    <Badge variant="outline" className="self-start">
                      {t('admin:featured.notEligible')}
                    </Badge>
                  )}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={change.isPending}
                  aria-label={t('admin:featured.unpinNamed', { title: row.title })}
                  onClick={() => unpin(row.projectId)}
                >
                  {t('admin:featured.unpin')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </QueryBoundary>
    </section>
  );
}
