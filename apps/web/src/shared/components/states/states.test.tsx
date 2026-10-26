import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import { InboxIcon } from 'lucide-react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../../test/render-app';

import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { LoadingSkeleton } from './LoadingSkeleton';
import { QueryBoundary } from './QueryBoundary';
import { shortReference } from './request-reference';

import { ApiError, NetworkError } from '@/shared/api/api-error';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';
import { ToastHost } from '@/shared/ui/toast';

// Loading, empty and error states (PM0.3-S08, UI-03). Test-only strings below are not UI copy.
const EMPTY_TITLE = 'empty-title';
const EMPTY_TEXT = 'empty-text';
const ITEM = 'item-text';

beforeAll(async () => {
  await setupAppTest();
  await import('@/shared/ui/sonner'); // lazy toast chunk, loaded up front
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks(); // only spies; the shared setup's matchMedia stub stays
});

const PLAIN_ERROR = new Error('x');
const UNKNOWN_ERROR = new TypeError('boom');

describe('shortReference (D-202)', () => {
  const V4 = '84183ef5-a778-412e-8f4e-6b81e7774685';
  const V7 = '0192f3a1-7c4e-7b2d-9a10-5e6f7a8b9c0d';

  it('UUID v4 (what the API generates) shows the first 8 characters', () => {
    expect(shortReference(V4)).toBe('84183ef5');
  });

  it('UUID v7 shows the last 8 characters (the first 8 are a timestamp)', () => {
    expect(shortReference(V7)).toBe('7a8b9c0d');
  });

  it('short client IDs are shown whole; long ones by their first 8 characters', () => {
    expect(shortReference('edge-1')).toBe('edge-1');
    expect(shortReference('client.request.0001')).toBe('client.r');
  });

  it('the shown part is always searchable: a substring of the full logged ID', () => {
    for (const id of [V4, V7, 'edge-1', 'client.request.0001']) {
      expect(id).toContain(shortReference(id));
    }
  });
});

describe('LoadingSkeleton', () => {
  it.each(['list', 'card', 'detail'] as const)(
    '%s renders the requested count, busy',
    (variant) => {
      renderApp(<LoadingSkeleton variant={variant} count={4} />);
      const status = screen.getByRole('status');
      expect(status.getAttribute('aria-busy')).toBe('true');
      expect(status.textContent).toContain('Loading…');
      expect(status.querySelectorAll('[data-slot="skeleton-item"]')).toHaveLength(4);
    },
  );
});

describe('EmptyState', () => {
  it('shows icon, title, description and action', () => {
    renderApp(
      <EmptyState
        icon={InboxIcon}
        title={EMPTY_TITLE}
        description={EMPTY_TEXT}
        action={<button type="button">{ITEM}</button>}
      />,
    );
    expect(screen.getByRole('heading', { name: EMPTY_TITLE })).toBeTruthy();
    expect(screen.getByText(EMPTY_TEXT)).toBeTruthy();
    expect(screen.getByRole('button', { name: ITEM })).toBeTruthy();
  });
});

describe('ErrorState', () => {
  it('shows the mapped message, a short reference and a working retry', () => {
    const onRetry = vi.fn();
    const error = new ApiError(
      'NOT_FOUND',
      404,
      'x',
      undefined,
      '84183ef5-a778-412e-8f4e-6b81e7774685',
    );
    renderApp(<ErrorState error={error} onRetry={onRetry} />);
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain("We couldn't find what you were looking for.");
    expect(alert.textContent).toContain('Reference: 84183ef5');
    expect(alert.textContent).not.toContain('NOT_FOUND');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('disables retry while it runs, so it cannot send a second request', () => {
    const onRetry = vi.fn();
    renderApp(<ErrorState error={PLAIN_ERROR} onRetry={onRetry} retrying />);
    const retry = screen.getByRole('button', { name: 'Try again' }) as HTMLButtonElement;
    expect(retry.disabled).toBe(true);
    fireEvent.click(retry);
    expect(onRetry).not.toHaveBeenCalled();
  });

  it('uses the offline message when the browser is offline; generic message for other errors', () => {
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    renderApp(<ErrorState error={new NetworkError(false)} />);
    expect(screen.getByRole('alert').textContent).toContain("You're offline.");
    cleanup();
    onLine.mockRestore();
    renderApp(<ErrorState error={UNKNOWN_ERROR} />);
    expect(screen.getByRole('alert').textContent).toContain('Something went wrong on our side.');
    expect(screen.getByRole('alert').textContent).not.toContain('Reference');
  });
});

describe('QueryBoundary', () => {
  function renderQuery(queryFn: () => Promise<string[]>, client = new QueryClient()) {
    function Probe() {
      const query = useQuery({ queryKey: ['items'], queryFn, retry: false });
      return (
        <QueryBoundary
          query={query}
          isEmpty={(items) => items.length === 0}
          empty={{ title: EMPTY_TITLE }}
        >
          {(items) => (
            <ul>
              {items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
        </QueryBoundary>
      );
    }
    render(
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <I18nextProvider i18n={i18next}>
            <Probe />
            <ToastHost />
          </I18nextProvider>
        </ThemeProvider>
      </QueryClientProvider>,
    );
    return client;
  }

  it('pending shows the skeleton, then the content', async () => {
    renderQuery(async () => [ITEM]);
    expect(screen.getByRole('status').getAttribute('aria-busy')).toBe('true');
    expect(await screen.findByText(ITEM)).toBeTruthy();
  });

  it('an empty result shows the empty state', async () => {
    renderQuery(async () => []);
    expect(await screen.findByRole('heading', { name: EMPTY_TITLE })).toBeTruthy();
  });

  it('an error shows ErrorState, and Retry runs the query again', async () => {
    const queryFn = vi
      .fn<() => Promise<string[]>>()
      .mockRejectedValueOnce(
        new ApiError('INTERNAL_ERROR', 503, 'x', undefined, 'abcdef12-0000-4000-8000-000000000000'),
      )
      .mockResolvedValueOnce([ITEM]);
    renderQuery(queryFn);
    expect((await screen.findByRole('alert')).textContent).toContain('Reference: abcdef12');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    });
    expect(await screen.findByText(ITEM)).toBeTruthy();
    expect(queryFn).toHaveBeenCalledTimes(2);
  });

  it('a failed background refetch keeps the content and shows a toast', async () => {
    const queryFn = vi
      .fn<() => Promise<string[]>>()
      .mockResolvedValueOnce([ITEM])
      .mockRejectedValueOnce(new ApiError('INTERNAL_ERROR', 503, 'x'));
    const client = renderQuery(queryFn);
    expect(await screen.findByText(ITEM)).toBeTruthy();
    await act(async () => {
      await client.refetchQueries({ queryKey: ['items'] }).catch(() => {});
    });
    await waitFor(() =>
      expect(screen.getByText('Something went wrong on our side. Please try again.')).toBeTruthy(),
    );
    expect(screen.getByText(ITEM)).toBeTruthy();
    expect(screen.queryByRole('alert', { name: /Try again/ })).toBeNull();
  });
});
