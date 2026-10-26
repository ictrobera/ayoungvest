import { FolderOpenIcon } from 'lucide-react';

import { Example, GallerySection } from './GallerySection';

import { ApiError, NetworkError } from '@/shared/api/api-error';
import { EmptyState } from '@/shared/components/states/EmptyState';
import { ErrorState } from '@/shared/components/states/ErrorState';
import { LoadingSkeleton } from '@/shared/components/states/LoadingSkeleton';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { Button } from '@/shared/ui/button';

// The UI-03 state components (PM0.3-S08) with fake queries and errors. Dev-only gallery (PM0.3-S11).

const refetch = () => Promise.resolve();
const idle = { error: null, isPending: false, isError: false, isFetching: false, refetch };
const FAKE_QUERIES = {
  pending: { ...idle, data: undefined, isPending: true },
  error: {
    ...idle,
    data: undefined,
    isError: true,
    error: new ApiError(
      'INTERNAL',
      500,
      'Example',
      undefined,
      '3f2c9a1e-0000-4000-8000-000000000000',
    ),
  },
  empty: { ...idle, data: [] as string[] },
  success: { ...idle, data: ['First item', 'Second item'] },
};

/** The loading, empty and error states, and QueryBoundary in each state (dev only, PM0.3-S11). */
export function StatesSection() {
  return (
    <GallerySection id="states" title="States">
      <Example title="LoadingSkeleton: list, card, detail, inline">
        <div className="grid w-full gap-6 sm:grid-cols-2">
          <LoadingSkeleton variant="list" count={2} />
          <LoadingSkeleton variant="card" count={1} />
          <LoadingSkeleton variant="detail" />
          <LoadingSkeleton variant="inline" />
        </div>
      </Example>
      <Example title="EmptyState">
        <EmptyState
          icon={FolderOpenIcon}
          title="Example empty title"
          description="Example empty description (feature text, not shipped)."
          action={<Button className="h-11">Example action</Button>}
        />
      </Example>
      <Example title="ErrorState: API error with reference, network error">
        <div className="grid w-full gap-6 sm:grid-cols-2">
          <ErrorState error={FAKE_QUERIES.error.error} onRetry={() => {}} />
          <ErrorState error={new NetworkError(false)} onRetry={() => {}} retrying />
        </div>
      </Example>
      <Example title="QueryBoundary: pending, error, empty, success">
        <div className="grid w-full gap-6 sm:grid-cols-2">
          {Object.entries(FAKE_QUERIES).map(([state, query]) => (
            <div key={state} className="rounded-md border p-3">
              <p className="mb-2 font-mono text-xs text-muted-foreground">{state}</p>
              <QueryBoundary
                query={query}
                isEmpty={(items) => items.length === 0}
                empty={{ title: 'Example empty title' }}
              >
                {(items) => (
                  <ul className="list-disc pl-5">
                    {items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                )}
              </QueryBoundary>
            </div>
          ))}
        </div>
      </Example>
    </GallerySection>
  );
}
