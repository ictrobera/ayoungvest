import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';

import { ROUTES } from '../routes';

import { useSession } from '@/features/auth/useSession';

// Onboarding until done (PP1.3-S09, ACC-07, D-261 A-8): a signed-in member who hasn't finished or
// skipped through onboarding is sent to /onboarding once per app load. After that they can go
// anywhere for the rest of the visit; the next load asks again. Inside RequireAuth.

const thisLoad = { shownOnboarding: false };

/** For tests: forget that this load already showed onboarding. */
export function resetOnboardingRedirect(): void {
  thisLoad.shownOnboarding = false;
}

export function RequireOnboarding() {
  const { data } = useSession();
  const { pathname } = useLocation();
  const onOnboarding = pathname === ROUTES.onboarding;
  useEffect(() => {
    if (onOnboarding) thisLoad.shownOnboarding = true;
  }, [onOnboarding]);
  const pending = data?.user && !data.user.onboardingCompleted;
  if (pending && !thisLoad.shownOnboarding && !onOnboarding) {
    return <Navigate to={ROUTES.onboarding} replace />;
  }
  return <Outlet />;
}
