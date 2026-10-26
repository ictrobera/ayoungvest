import { Navigate, Outlet } from 'react-router';

import { ROUTES } from '../routes';

import { SessionSkeleton } from './SessionSkeleton';

import { useSession } from '@/features/auth/useSession';

// The visitor landing (PM0.3-S06): members are sent to /home.
export function VisitorOnly() {
  const { data, isPending } = useSession();
  if (isPending) return <SessionSkeleton />;
  return data?.user ? <Navigate to={ROUTES.home} replace /> : <Outlet />;
}
