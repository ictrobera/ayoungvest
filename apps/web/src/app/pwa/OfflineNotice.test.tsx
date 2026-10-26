import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../test/render-app';

import { OfflineNotice } from './OfflineNotice';

import { queryClient } from '@/shared/api/query-client';

beforeAll(async () => {
  await setupAppTest();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('OfflineNotice (PM0.3-S09, D-205)', () => {
  it('shows nothing while online', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    renderApp(<OfflineNotice />);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows the approved offline message and "Try again" re-runs the active queries', () => {
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const refetch = vi.spyOn(queryClient, 'refetchQueries').mockResolvedValue();
    renderApp(<OfflineNotice />);

    expect(screen.getByRole('status').textContent).toContain(
      "You're offline. Check your connection and try again.",
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledWith({ type: 'active' });

    onLine.mockReturnValue(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(screen.queryByRole('status')).toBeNull();
  });
});
