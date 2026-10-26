import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/cn';
import { Skeleton } from '@/shared/ui/skeleton';

// Loading placeholders (PM0.3-S08, UI-03): announced once as "Loading…" (busy status region); the
// shapes themselves are hidden from assistive tech. No animation with reduced motion (Skeleton).

export type SkeletonVariant = 'list' | 'card' | 'detail' | 'inline';

/** Placeholder shapes for a `list`, `card`, `detail` or `inline` view while data loads (UI-03). */
export function LoadingSkeleton({
  variant = 'list',
  count = 3,
  className,
}: {
  variant?: SkeletonVariant;
  count?: number;
  className?: string;
}) {
  const { t } = useTranslation();
  const rows = Array.from({ length: count }, (_, index) => index);
  return (
    <div
      role="status"
      aria-busy="true"
      className={cn(variant === 'inline' ? 'inline-flex' : 'block', className)}
    >
      <span className="sr-only">{t('common:loading')}</span>
      <div aria-hidden>
        {variant === 'list' && (
          <ul className="flex flex-col gap-4">
            {rows.map((row) => (
              <li key={row} data-slot="skeleton-item" className="flex items-center gap-3">
                <Skeleton className="size-10 shrink-0 rounded-full" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </li>
            ))}
          </ul>
        )}
        {variant === 'card' && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((row) => (
              <div key={row} data-slot="skeleton-item" className="flex flex-col gap-3">
                <Skeleton className="h-32 w-full" />
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            ))}
          </div>
        )}
        {variant === 'detail' && (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-8 w-1/2" />
            {rows.map((row) => (
              <Skeleton key={row} data-slot="skeleton-item" className="h-4 w-full" />
            ))}
          </div>
        )}
        {variant === 'inline' && <Skeleton data-slot="skeleton-item" className="h-4 w-24" />}
      </div>
    </div>
  );
}
