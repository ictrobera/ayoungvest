import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setupAppTest } from '../test/render-app';

import { RouteError } from './RouteError';

import { errorReporting } from '@/features/error-reporting/error-reporting';

// The route error page reports what it shows (PP1.14-S09, D-602); errorReporting decides what is
// worth sending (a 404 isn't).

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('RouteError', () => {
  it('reports the error that reached it, once', async () => {
    const report = vi.spyOn(errorReporting, 'report').mockImplementation(() => {});
    const failure = new Error('loader failed');
    const router = createMemoryRouter([
      {
        path: '/',
        errorElement: <RouteError />,
        loader: () => {
          throw failure;
        },
        element: null,
      },
    ]);
    render(<RouterProvider router={router} />);
    expect(await screen.findByRole('heading')).toBeTruthy();
    // The report is sent from an effect, after the heading is on screen (CI's slower runner).
    await waitFor(() => expect(report).toHaveBeenCalledWith(failure, 'route'));
  });
});
