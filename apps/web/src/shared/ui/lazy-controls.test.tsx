import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { renderApp, setupAppTest } from '../../test/render-app';

import { showToast, ToastHost } from './toast';

import { ThemeToggle } from '@/app/nav/ThemeToggle';
import { LanguageSwitcher } from '@/features/settings/components/LanguageSwitcher';

// Lazy controls (M0.3 bundle follow-up): light stand-ins with the same names open the real Radix controls on
// first use, focus returns to the trigger, and the first toast is shown once sonner has loaded.

beforeAll(async () => {
  await setupAppTest();
  // Load the lazy chunks up front so tests check behaviour, not cold import time.
  await Promise.all([
    import('@/features/settings/components/LanguageSelect'),
    import('@/app/nav/ThemeMenu'),
    import('./sonner'),
  ]);
});
afterEach(cleanup);

const HELLO = 'toast-check'; // test-only text, not UI copy

describe('stand-ins before first use', () => {
  it('render with the same accessible names and closed state', () => {
    renderApp(
      <>
        <LanguageSwitcher />
        <ThemeToggle />
      </>,
    );
    const language = screen.getByRole('combobox', { name: 'Language' });
    expect(language.getAttribute('aria-expanded')).toBe('false');
    expect(language.textContent).toContain('English');
    const theme = screen.getByRole('button', { name: 'Theme' });
    expect(theme.getAttribute('aria-haspopup')).toBe('menu');
  });
});

describe('first use', () => {
  it('ArrowDown on the language stand-in opens the real list; Escape returns focus', async () => {
    renderApp(<LanguageSwitcher />);
    await act(async () => {
      fireEvent.keyDown(screen.getByRole('combobox', { name: 'Language' }), { key: 'ArrowDown' });
    });
    expect(await screen.findAllByRole('option')).toHaveLength(3);
    await act(async () => {
      fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
    });
    expect(screen.queryByRole('listbox')).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Language' })),
    );
  });

  it('a click on the theme stand-in opens the real menu', async () => {
    renderApp(<ThemeToggle />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Theme' }));
    });
    expect(await screen.findAllByRole('menuitemradio')).toHaveLength(3);
  });
});

describe('toasts on demand', () => {
  it('nothing is mounted until the first toast, which is then shown', async () => {
    renderApp(<ToastHost />);
    expect(document.querySelector('[data-sonner-toaster]')).toBeNull();
    // Not awaited inside act(): the toast waits for the Toaster render that act() would hold back.
    const shown = showToast((toast) => toast(HELLO));
    expect(await screen.findByText(HELLO)).toBeTruthy();
    await shown;
  });
});
