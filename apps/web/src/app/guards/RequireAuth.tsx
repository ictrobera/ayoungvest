import { Navigate, Outlet, useLocation } from 'react-router';

import { SessionSkeleton } from './SessionSkeleton';

import { signInPath } from '@/features/auth/next-path';
import { useSession } from '@/features/auth/useSession';

// Member routes (PM0.3-S06): visitors go to /sign-in?next=<this path> ("Coming soon" until P1.1,
// D-199). UX only; the API enforces access (C-1).
export function RequireAuth() {
  const { data, isPending } = useSession();
  const location = useLocation();
  if (isPending) return <SessionSkeleton />;
  if (!data?.user) {
    return <Navigate to={signInPath(location.pathname + location.search)} replace />;
  }
  return <Outlet />;
}
