import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { renderApp, setupAppTest } from '../../test/render-app';

import { showToast, ToastHost } from './toast';

beforeAll(async () => {
  await setupAppTest();
  await Promise.all([import('sonner'), import('./sonner')]); // lazy toast chunks, loaded up front
});
afterEach(cleanup);

describe('Toaster (PM0.4-S46, D-218)', () => {
  it('the loading spinner stops when the system asks for reduced motion', async () => {
    renderApp(<ToastHost />);
    const shown = showToast((toast) => toast.loading('Saving'));
    // The toast library is a lazy chunk: allow for a slow import on a busy machine (PP1.3-S06).
    const toastEl = await screen.findByText('Saving', {}, { timeout: 5000 });
    await shown;
    const spinner = toastEl.closest('[data-sonner-toast]')?.querySelector('svg.animate-spin');
    expect(spinner?.getAttribute('class')).toContain('motion-reduce:animate-none');
  });
});
