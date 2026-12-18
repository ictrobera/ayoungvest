import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../test/render-app';

import { FocusOnNavigate, resetFocusOnNavigate } from './FocusOnNavigate';

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  resetFocusOnNavigate();
});

/** Lets the watch run a few ticks (it checks every 50 ms). */
const frame = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 120)));

// Test pages (not interface text): paths and names as values, out of the JSX.
const [A, B, X, C] = ['/a', '/b', '/x', '/c'];
const [NEXT, AGAIN, PAGE_B, FIELD, SLOW] = ['Next', 'Again', 'Page B', 'Field', 'Slow'];

/** A link that stays a few frames after the path changed, as the old page does in a transition. */
function Lingering() {
  const { pathname } = useLocation();
  const [shown, setShown] = useState(true);
  useEffect(() => {
    if (pathname !== '/s') {
      const timer = setTimeout(() => setShown(false), 300);
      return () => clearTimeout(timer);
    }
  }, [pathname]);
  return shown && pathname !== '/c' ? <Link to={B}>{SLOW}</Link> : null;
}

function Pages() {
  return (
    <>
      <FocusOnNavigate />
      <main id="main" tabIndex={-1}>
        <Routes>
          <Route path={A} element={<Link to={B}>{NEXT}</Link>} />
          <Route path={B} element={<h2>{PAGE_B}</h2>} />
          <Route path={X} element={<Link to={C}>{AGAIN}</Link>} />
          <Route path={C} element={<input aria-label={FIELD} ref={(el) => el?.focus()} />} />
        </Routes>
        <Lingering />
      </main>
    </>
  );
}

describe('FocusOnNavigate (R4-F1, ACC-A-01)', () => {
  it('leaves the first load alone, then moves lost focus to main after a navigation', async () => {
    renderApp(<Pages />, { path: '/a' });
    await frame();
    expect(document.activeElement).toBe(document.body);

    const next = screen.getByRole('link', { name: 'Next' });
    next.focus();
    await act(async () => {
      fireEvent.click(next);
    });
    await frame();
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('waits while the old page, with the focused link, is still on screen', async () => {
    renderApp(<Pages />, { path: '/s' });
    const slow = screen.getByRole('link', { name: SLOW });
    slow.focus();
    await act(async () => {
      fireEvent.click(slow);
    });
    await act(() => new Promise((resolve) => setTimeout(resolve, 120)));
    expect(document.activeElement).toBe(slow); // still on screen, and the watch goes on
    await act(() => new Promise((resolve) => setTimeout(resolve, 300))); // the link goes
    await frame();
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('leaves focus that was let go on purpose (blur) on the page', async () => {
    renderApp(<Pages />, { path: '/a' });
    const next = screen.getByRole('link', { name: NEXT });
    next.focus();
    await act(async () => {
      fireEvent.click(next);
    });
    await frame();
    expect(document.activeElement).toBe(screen.getByRole('main'));
    act(() => screen.getByRole('main').blur());
    await frame();
    await frame();
    expect(document.activeElement).toBe(document.body);
  });

  it('still moves focus when the component remounts with the navigation', async () => {
    function Remounting() {
      const { pathname } = useLocation();
      return <FocusOnNavigate key={pathname} />;
    }
    renderApp(
      <>
        <Remounting />
        <main id="main" tabIndex={-1}>
          <Routes>
            <Route path={A} element={<Link to={B}>{NEXT}</Link>} />
            <Route path={B} element={<h2>{PAGE_B}</h2>} />
          </Routes>
        </main>
      </>,
      { path: '/a' },
    );
    const next = screen.getByRole('link', { name: NEXT });
    next.focus();
    await act(async () => {
      fireEvent.click(next);
    });
    await frame();
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('keeps the focus a page set itself', async () => {
    renderApp(<Pages />, { path: '/x' });
    await act(async () => {
      fireEvent.click(screen.getByRole('link', { name: 'Again' }));
    });
    await frame();
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Field' }));
  });

  // R4-F4: a test ended mid-watch and jsdom was torn down; the next tick threw
  // "document is not defined".
  it('stops watching once the document is gone', async () => {
    renderApp(<Pages />, { path: '/a' });
    const next = screen.getByRole('link', { name: NEXT });
    next.focus();
    vi.useFakeTimers();
    try {
      await act(async () => {
        fireEvent.click(next);
      });
      act(() => vi.advanceTimersByTime(400)); // the test page's own timer (Lingering) is done
      expect(vi.getTimerCount()).toBe(1); // the watch still runs (2 s)
      vi.stubGlobal('document', undefined);
      try {
        expect(() => vi.advanceTimersByTime(3_000)).not.toThrow();
        expect(vi.getTimerCount()).toBe(0);
      } finally {
        vi.unstubAllGlobals();
      }
    } finally {
      vi.useRealTimers();
    }
  });
});
