import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../../test/render-app';

import { LandingPage } from './LandingPage';

// "Start building" (PM0.4-S52, D-217): shown with its hint only once sign-up is live in the nav
// config; until then the status line takes its place.
const navState = vi.hoisted(() => ({ signUpLive: false }));
vi.mock('@/app/nav/nav-items', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/nav/nav-items')>();
  return {
    ...actual,
    visibleNavItems: (placement: Parameters<typeof actual.visibleNavItems>[0]) =>
      placement === 'landing' && navState.signUpLive
        ? actual.NAV_ITEMS.filter((item) => item.id === 'startBuilding').map(
            ({ disabled: _disabled, ...item }) => item,
          )
        : actual.visibleNavItems(placement),
  };
});

beforeAll(setupAppTest);
afterEach(cleanup);

describe('LandingPage (PM0.4-S52)', () => {
  it('before sign-up: the status line, and no link anywhere on the page', () => {
    navState.signUpLive = false;
    renderApp(<LandingPage />, { path: '/' });
    expect(screen.getByText('AyoungVest is getting ready to open.')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByText("First, you'll create your account.")).toBeNull();
  });

  it('once sign-up is live: "Start building" leads to sign-up, with its hint', () => {
    navState.signUpLive = true;
    renderApp(<LandingPage />, { path: '/' });
    expect(screen.getByRole('link', { name: 'Start building' }).getAttribute('href')).toBe(
      '/sign-up',
    );
    expect(screen.getByText("First, you'll create your account.")).toBeTruthy();
    expect(screen.queryByText('AyoungVest is getting ready to open.')).toBeNull();
  });

  it('shows the three cards, four stages and four starting points, none of them links', () => {
    navState.signUpLive = false;
    renderApp(<LandingPage />, { path: '/' });
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Start a venture',
      'Prototype an invention',
      'Find people to build with',
      'Notice a problem',
      'Shape an idea',
      'Build and test',
      'Grow your impact',
    ]);
    expect(screen.getByText('A skill you want to put to work')).toBeTruthy();
  });
});
