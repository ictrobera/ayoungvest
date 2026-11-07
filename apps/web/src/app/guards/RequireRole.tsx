import { Outlet } from 'react-router';

import { AppLayout } from '../layouts/AppLayout';

import { useSession, type SessionUser } from '@/features/auth/useSession';
import { NotFoundPage } from '@/shared/components/NotFoundPage';

// Role routes (PM0.3-S06; role lists PP1.2-S03): inside RequireAuth, so the session is loaded. A
// user with none of the roles sees "Page not found", mirroring the API's concealment rule (A-7,
// D-199). Outside the admin frame it shows the member frame; inside it (`bare`), just the page.
export function RequireRole({
  roles,
  bare = false,
}: {
  roles: readonly SessionUser['roles'][number][];
  bare?: boolean;
}) {
  const { data } = useSession();
  const userRoles = data?.user?.roles ?? [];
  if (!roles.some((role) => userRoles.includes(role))) {
    return bare ? (
      <NotFoundPage />
    ) : (
      <AppLayout>
        <NotFoundPage />
      </AppLayout>
    );
  }
  return <Outlet />;
}
