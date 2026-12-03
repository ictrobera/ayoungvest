import { AlertTriangleIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { useSystemStatus } from '../hooks';

import { useSession } from '@/features/auth/useSession';

// Overdue data requests (PP1.13-S04b; D-572, D-578 answer 4): on every admin page, for admins only,
// while requests are open past their due date, with a link to the overdue ones. `/admin` opens the
// first section, so there is no home page to hold it.

const ADMIN = 'admin';
const OVERDUE_REQUESTS = '/admin/data-requests?overdue=1';

export function OverdueRequestsNotice() {
  const { t } = useTranslation('admin');
  const isAdmin = (useSession().data?.user?.roles ?? []).includes(ADMIN);
  const { data } = useSystemStatus({ enabled: isAdmin });
  const count = data?.overdueDataRequests ?? 0;
  if (!isAdmin || count === 0) return null;
  return (
    <div
      role="status"
      className="mx-4 mt-4 flex flex-wrap items-center gap-3 rounded-md border border-warning/60 p-3 text-sm"
    >
      <AlertTriangleIcon className="size-5 shrink-0 text-warning" aria-hidden />
      <p>{t('metrics.overdueRequests', { count })}</p>
      <Link
        to={OVERDUE_REQUESTS}
        className="inline-flex min-h-11 items-center font-medium underline underline-offset-4"
      >
        {t('metrics.overdueRequestsLink')}
      </Link>
    </div>
  );
}
