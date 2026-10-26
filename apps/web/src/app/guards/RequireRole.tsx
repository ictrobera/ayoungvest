import { Outlet } from 'react-router';

import { AppLayout } from '../layouts/AppLayout';

import { useSession } from '@/features/auth/useSession';
import { NotFoundPage } from '@/shared/components/NotFoundPage';

// Role routes (PM0.3-S06): inside RequireAuth, so the session is loaded. A member without the role
// sees "Page not found" in the member frame, mirroring the API's concealment rule (A-7, D-199).
export function RequireRole({ role }: { role: string }) {
  const { data } = useSession();
  if (!data?.user?.roles.includes(role)) {
    return (
      <AppLayout>
        <NotFoundPage />
      </AppLayout>
    );
  }
  return <Outlet />;
}
