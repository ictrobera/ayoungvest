import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { EmptyState, type EmptyStateProps } from './EmptyState';
import { ErrorState } from './ErrorState';
import { LoadingSkeleton, type SkeletonVariant } from './LoadingSkeleton';

import { errorMessage } from '@/shared/api/error-messages';
import { showToast } from '@/shared/ui/toast';

// The UI-03 standard for any query (PM0.3-S08): skeleton while pending, error with retry, empty
// state, or the content. A failed background refetch keeps the data on screen and shows a toast.

/** The parts of a TanStack Query result (plain or infinite) the boundary needs. */
type QueryState<T> = {
  data: T | undefined;
  error: unknown;
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  refetch: () => Promise<unknown>;
};

/** Renders a query's pending, error, empty or loaded state; `children` gets the data (UI-03). */
export function QueryBoundary<T>({
  query,
  skeleton = 'list',
  isEmpty,
  empty,
  children,
}: {
  query: QueryState<T>;
  skeleton?: SkeletonVariant;
  isEmpty?: (data: T) => boolean;
  empty?: EmptyStateProps;
  children: (data: T) => ReactNode;
}) {
  const { t } = useTranslation(['errors']);
  const { data, error, isPending, isError, isFetching, refetch } = query;
  const hasData = data !== undefined;

  useEffect(() => {
    if (!isError || !hasData) return;
    const message = errorMessage(error);
    void showToast((toast) => toast.error(t(message.key, message.values ?? {})));
  }, [isError, hasData, error, t]);

  if (isPending) return <LoadingSkeleton variant={skeleton} />;
  if (!hasData) {
    return isError ? (
      <ErrorState error={error} onRetry={() => void refetch()} retrying={isFetching} />
    ) : null;
  }
  if (empty && isEmpty?.(data)) return <EmptyState {...empty} />;
  return <>{children(data)}</>;
}
