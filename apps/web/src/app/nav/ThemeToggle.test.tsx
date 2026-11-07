import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { renderApp, setupAppTest } from '../../test/render-app';

import { ThemeToggle } from './ThemeToggle';

beforeAll(async () => {
  await setupAppTest();
  await import('./ThemeMenu'); // lazy chunk (M0.3 bundle follow-up), loaded up front
});
afterEach(() => {
  cleanup();
  window.localStorage.clear();
  document.documentElement.classList.remove('dark');
});

describe('ThemeToggle (PM0.3-S05, UI-04)', () => {
  it('has the accessible name "Theme" and a 44 px target', () => {
    renderApp(<ThemeToggle />);
    expect(screen.getByRole('button', { name: 'Theme' }).className).toContain('size-11');
  });

  it('offers Light, Dark and System and applies Dark at once', async () => {
    renderApp(<ThemeToggle />);
    await act(async () => {
      fireEvent.keyDown(screen.getByRole('button', { name: 'Theme' }), { key: 'Enter' });
    });
    const items = await screen.findAllByRole('menuitemradio');
    expect(items.map((item) => item.textContent)).toEqual(['Light', 'Dark', 'System']);
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitemradio', { name: 'Dark' }));
    });
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem('av:theme')).toBe('dark');
  });
});
