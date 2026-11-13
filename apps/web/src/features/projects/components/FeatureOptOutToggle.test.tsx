import type { ProjectDto } from '@ayoungvest/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import { Suspense } from 'react';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setupAppTest } from '../../../test/render-app';

import { FeatureOptOutToggle } from './FeatureOptOutToggle';

// "Keep out of featured picks" (PP1.8-S19, PRJ-14; D-371).

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const PROJECT = {
  id: '0190a3b4-0000-7000-8000-0000000000c1',
  myPermission: 'owner',
  featureOptOut: false,
} as ProjectDto;

function open(project: ProjectDto) {
  const sent: { method: string; url: string; body: unknown }[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    sent.push({
      method: init?.method ?? 'GET',
      url: String(input),
      body: init?.body ? JSON.parse(String(init.body)) : null,
    });
    return new Response(null, { status: 204 });
  });
  const router = createMemoryRouter([
    { path: '/', element: <FeatureOptOutToggle project={project} /> },
  ]);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nextProvider i18n={i18next}>
        <Suspense>
          <RouterProvider router={router} />
        </Suspense>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  return sent;
}

describe('[PRJ-14] keep out of featured picks', () => {
  it('the owner turns it on; the choice is sent', async () => {
    const sent = open(PROJECT);
    const toggle = await screen.findByRole('switch', { name: 'Keep out of featured picks' });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(
      screen.getByRole('link', { name: 'How we choose featured projects' }).getAttribute('href'),
    ).toBe('/about/featured');
    fireEvent.click(toggle);
    await waitFor(() =>
      expect(sent[0]).toMatchObject({
        method: 'PUT',
        url: expect.stringContaining(`/projects/${PROJECT.id}/feature-opt-out`),
        body: { optOut: true },
      }),
    );
  });

  it('only the owner sees it', () => {
    open({ ...PROJECT, myPermission: 'editor' });
    expect(screen.queryByRole('switch')).toBeNull();
  });
});
