import { Skeleton } from '@/shared/ui/skeleton';

// Shown while the session loads (PM0.3-S06), before the layout is known.
export function SessionSkeleton() {
  return <Skeleton className="mx-auto mt-10 h-8 w-48" />;
}
