import { act, cleanup, fireEvent, screen, within, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { setupAppTest, renderApp } from '../../test/render-app';
import { AppLayout } from '../layouts/AppLayout';

import { BottomTabBar } from './BottomTabBar';
import { SideNav } from './SideNav';

beforeAll(setupAppTest);
afterEach(cleanup);

describe('BottomTabBar (UI-02)', () => {
  it('shows exactly 5 tabs: Home, Network, Marketplace, Opportunities, More', () => {
    renderApp(<BottomTabBar />);
    const nav = screen.getByRole('navigation', { name: 'Main' });
    const tabs = within(nav).getAllByRole('listitem');
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      'Home',
      'Network',
      'Marketplace',
      'Opportunities',
      'More',
    ]);
  });

  it('marks the current page', () => {
    renderApp(<BottomTabBar />, { path: '/network' });
    expect(screen.getByRole('link', { name: 'Network' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBeNull();
  });

  it('More opens a sheet with Profile and Settings; Escape closes it and refocuses More', async () => {
    renderApp(<BottomTabBar />);
    const more = screen.getByRole('button', { name: 'More' });
    await act(async () => {
      more.focus();
      fireEvent.click(more);
    });
    const sheet = screen.getByRole('dialog', { name: 'More' });
    const links = within(within(sheet).getByRole('navigation', { name: 'More' })).getAllByRole(
      'link',
    );
    expect(links.map((link) => link.textContent)).toEqual(['Profile', 'Settings']);
    expect(within(sheet).getByRole('combobox', { name: 'Language' })).toBeTruthy();
    expect(within(sheet).getByRole('button', { name: 'Theme' })).toBeTruthy();

    await act(async () => {
      fireEvent.keyDown(sheet, { key: 'Escape' });
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    // Radix gives focus back just after closing; a busy CI runner can check first (PR #62).
    await waitFor(() => expect(document.activeElement).toBe(more));
  });
});

describe('SideNav (UI-01)', () => {
  it('lists the R1 items in order with "Post a project" first; nothing from later releases', () => {
    renderApp(<SideNav />);
    const nav = screen.getByRole('navigation', { name: 'Main' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      'Post a project',
      'Home',
      'Network',
      'Marketplace',
      'Opportunities',
      'Notifications',
      'Profile',
    ]);
    expect(links[0]!.getAttribute('href')).toBe('/projects/new');
  });
});

// ThemeToggle and SkipLink have their own tests (PR A); here: how the layout puts them together.
describe('AppLayout (ACC-A-01)', () => {
  it('the skip link comes first and moves focus to main', async () => {
    renderApp(<AppLayout />);
    const skip = screen.getByRole('link', { name: 'Skip to main content' });
    const focusables = document.querySelectorAll('a[href], button');
    expect(focusables[0]).toBe(skip);
    await act(async () => {
      fireEvent.click(skip);
    });
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('has labelled landmarks, the bell in the top bar and the Post a project FAB', () => {
    renderApp(<AppLayout />);
    expect(screen.getByRole('banner')).toBeTruthy();
    expect(screen.getByRole('main').id).toBe('main');
    const banner = screen.getByRole('banner');
    expect(within(banner).getByRole('link', { name: 'Notifications' })).toBeTruthy();
    expect(within(banner).getByRole('link', { name: 'AyoungVest' })).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Post a project' })).toHaveLength(2); // side + FAB
    // Side nav and tab bar are both in the DOM (both labelled "Main"); CSS shows one per width.
    expect(screen.getAllByRole('navigation', { name: 'Main' })).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'More' })).toBeTruthy();
  });
});

describe('the Post a project FAB (UX-F2, USE-01)', () => {
  it.each(['/onboarding', '/projects/new', '/projects/0190a0b1-0000-7000-8000-000000000001/edit'])(
    'is left out on %s, where it covered the page; the side nav keeps its button',
    (path) => {
      renderApp(<AppLayout />, { path });
      expect(screen.getAllByRole('link', { name: 'Post a project' })).toHaveLength(1); // side only
    },
  );

  it('shows on the other member pages, such as a project team page', () => {
    renderApp(<AppLayout />, { path: '/projects/0190a0b1-0000-7000-8000-000000000001/team' });
    expect(screen.getAllByRole('link', { name: 'Post a project' })).toHaveLength(2);
  });
});
