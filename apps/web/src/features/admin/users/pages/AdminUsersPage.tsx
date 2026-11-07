import type { AdminUser } from '@ayoungvest/shared';
import { ChevronRightIcon, UsersIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';

import { useAdminUsers } from '../../hooks';

import { useSession } from '@/features/auth/useSession';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { SELECT_TRIGGER_CLASS } from '@/shared/ui/select-trigger-class';

// /admin/users (PP1.2-S04, ADM-01): admins and moderators search accounts. The search waits 300 ms
// after typing; query and filters live in the URL. Moderators see no emails (D-252); they open
// users read-only (D-255 A-9).

const ROLES = ['member', 'curator', 'moderator', 'admin'] as const;
const STATUSES = ['active', 'suspended', 'banned', 'pending_deletion', 'deleted'] as const;
const DEBOUNCE_MS = 300;

export function AdminUsersPage() {
  const { t } = useTranslation(['admin']);
  const isAdmin = useSession().data?.user?.roles.includes('admin') ?? false;
  const [params, setParams] = useSearchParams();
  // Opening a result cancels a search still waiting, so it can't pull the page back to the list.
  const leaving = useRef(false);
  const filters = {
    q: params.get('q') ?? '',
    role: params.get('role') ?? '',
    status: params.get('status') ?? '',
  };
  const [text, setText] = useState(filters.q);
  const query = useAdminUsers(filters);

  const update = (name: keyof typeof filters, value: string) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(name, value);
      else next.delete(name);
      return next;
    });

  const onRole = (value: string) => update('role', value);
  const onStatus = (value: string) => update('status', value);

  useEffect(() => {
    if (text.trim() === filters.q) return;
    const timer = setTimeout(() => {
      if (!leaving.current) update('q', text.trim());
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  });

  return (
    <section className="mx-auto w-full max-w-4xl">
      <PageMeta title={t('admin:users.title')} />
      <h1 className="text-2xl font-semibold tracking-tight">{t('admin:users.title')}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {t(isAdmin ? 'admin:users.introAdmin' : 'admin:users.introModerator')}
      </p>
      <div className="mt-6 grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="users-q">{t('admin:users.search')}</Label>
          <Input
            id="users-q"
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            autoComplete="off"
          />
        </div>
        <FilterSelect
          id="users-role"
          label={t('admin:users.role')}
          value={filters.role}
          onChange={onRole}
          options={[
            ['', t('admin:users.anyRole')],
            ...ROLES.map((role) => [role, t(`admin:roles.${role}`)] as const),
          ]}
        />
        <FilterSelect
          id="users-status"
          label={t('admin:users.status')}
          value={filters.status}
          onChange={onStatus}
          options={[
            ['', t('admin:users.anyStatus')],
            ...STATUSES.map((status) => [status, t(`admin:users.statuses.${status}`)] as const),
          ]}
        />
      </div>
      <div className="mt-6">
        <QueryBoundary
          query={query}
          isEmpty={(data) => data.pages.every((page) => page.data.length === 0)}
          empty={{
            icon: UsersIcon,
            title: t('admin:users.empty.title'),
            description: t('admin:users.empty.text'),
          }}
        >
          {(data) => (
            <>
              <ul className="flex flex-col divide-y rounded-md border">
                {data.pages
                  .flatMap((page) => page.data)
                  .map((user) => (
                    <UserRow key={user.id} user={user} onOpen={() => (leaving.current = true)} />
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
    </section>
  );
}

function FilterSelect({
  id,
  label,
  value,
  onChange,
  options,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly (readonly [string, string])[];
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        data-size="default"
        className={`${SELECT_TRIGGER_CLASS} w-full bg-background`}
      >
        {options.map(([optionValue, text]) => (
          <option key={optionValue} value={optionValue}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Name, email (admins only), roles, status and whether the email is confirmed. */
export function UserSummary({ user, hideName = false }: { user: AdminUser; hideName?: boolean }) {
  const { t } = useTranslation(['admin']);
  return (
    <span className="flex min-w-0 flex-col gap-1">
      {!hideName && (
        <span className="font-medium">{user.displayName ?? t('admin:users.noName')}</span>
      )}
      {user.email && <span className="text-sm break-all text-muted-foreground">{user.email}</span>}
      <span className="flex flex-wrap gap-1">
        {user.roles.map((role) => (
          <Badge key={role} variant="secondary">
            {t(`admin:roles.${role}`)}
          </Badge>
        ))}
        <Badge variant="outline">{t(`admin:users.statuses.${user.status}`)}</Badge>
        <Badge variant="outline">
          {t(user.emailVerified ? 'admin:users.emailConfirmed' : 'admin:users.emailNotConfirmed')}
        </Badge>
      </span>
    </span>
  );
}

function UserRow({ user, onOpen }: { user: AdminUser; onOpen: () => void }) {
  return (
    <li>
      <Link
        to={`/admin/users/${user.id}`}
        onClick={onOpen}
        className="flex min-h-11 items-center justify-between gap-3 px-4 py-3 hover:bg-accent"
      >
        <UserSummary user={user} />
        <ChevronRightIcon className="size-5 shrink-0" aria-hidden />
      </Link>
    </li>
  );
}
