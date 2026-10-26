import type { ReactNode } from 'react';

import { SessionSkeleton } from '../guards/SessionSkeleton';

import { AppLayout } from './AppLayout';
import { PublicLayout } from './PublicLayout';

import { useSession } from '@/features/auth/useSession';

// Pages open to everyone (PM0.3-S06): the member frame when signed in, the visitor frame otherwise
// (`/projects`, `/opportunities` and "Page not found").
export function AdaptiveLayout({ children }: { children?: ReactNode }) {
  const { data, isPending } = useSession();
  if (isPending) return <SessionSkeleton />;
  return data?.user ? <AppLayout>{children}</AppLayout> : <PublicLayout>{children}</PublicLayout>;
}
