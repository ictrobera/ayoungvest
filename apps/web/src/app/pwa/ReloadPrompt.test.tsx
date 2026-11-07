import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../test/render-app';

import ReloadPrompt from './ReloadPrompt';

import { ToastHost } from '@/shared/ui/toast';

const sw = vi.hoisted(() => ({
  needRefresh: false,
  setNeedRefresh: vi.fn(),
  updateServiceWorker: vi.fn(() => Promise.resolve()),
}));
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [sw.needRefresh, sw.setNeedRefresh],
    offlineReady: [false, vi.fn()],
    updateServiceWorker: sw.updateServiceWorker,
  }),
}));

beforeAll(async () => {
  await setupAppTest();
  await Promise.all([import('sonner'), import('@/shared/ui/sonner')]); // lazy toast chunks, loaded up front
});
afterEach(() => {
  cleanup();
  sw.setNeedRefresh.mockClear();
  sw.updateServiceWorker.mockClear();
});

describe('ReloadPrompt (PM0.3-S09, D-205)', () => {
  it('offers the update with Reload and Later, and reloads only on Reload', async () => {
    sw.needRefresh = true;
    renderApp(
      <>
        <ToastHost />
        <ReloadPrompt />
      </>,
    );
    expect(await screen.findByText('A new version of AyoungVest is available.')).toBeTruthy();
    expect(sw.updateServiceWorker).not.toHaveBeenCalled();

    // 44 px touch targets (ACC-A-01), set on the Toaster for every toast button.
    expect(screen.getByRole('button', { name: 'Reload' }).className).toContain('min-h-11');
    expect(screen.getByRole('button', { name: 'Later' }).className).toContain('min-h-11');
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(sw.updateServiceWorker).toHaveBeenCalledWith(true);
  });

  it('Later dismisses the prompt without reloading', async () => {
    sw.needRefresh = true;
    renderApp(
      <>
        <ToastHost />
        <ReloadPrompt />
      </>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Later' }));
    expect(sw.setNeedRefresh).toHaveBeenCalledWith(false);
    expect(sw.updateServiceWorker).not.toHaveBeenCalled();
  });
});
