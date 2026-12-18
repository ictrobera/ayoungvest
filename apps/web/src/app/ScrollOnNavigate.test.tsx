import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { Link, Route, Routes, useNavigate } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../test/render-app';

import { resetScrollOnNavigate, ScrollOnNavigate } from './ScrollOnNavigate';

beforeAll(setupAppTest);
const scrollTo = vi.fn();
beforeEach(() => {
  scrollTo.mockClear();
  vi.stubGlobal('scrollTo', scrollTo);
});
afterEach(() => {
  cleanup();
  resetScrollOnNavigate();
});

// Test pages (not interface text): paths and names as values, out of the JSX.
const [A, B, A_TAB] = ['/a', '/b', '/a?tab=2'];
const [NEXT, TAB, BACK, REPLACE] = ['Next', 'Tab', 'Back', 'Replace'];

function Go({ to, label }: { to: string | number; label: string }) {
  const navigate = useNavigate();
  const go = () => void (typeof to === 'number' ? navigate(to) : navigate(to, { replace: true }));
  return (
    <button type="button" onClick={go}>
      {label}
    </button>
  );
}

function Pages() {
  return (
    <>
      <ScrollOnNavigate />
      <Routes>
        <Route
          path={A}
          element={
            <>
              <Link to={B}>{NEXT}</Link>
              <Link to={A_TAB}>{TAB}</Link>
              <Go to={B} label={REPLACE} />
            </>
          }
        />
        <Route path={B} element={<Go to={-1} label={BACK} />} />
      </Routes>
    </>
  );
}

const click = (name: string) =>
  act(() => {
    fireEvent.click(screen.getByRole(name === NEXT || name === TAB ? 'link' : 'button', { name }));
  });

describe('ScrollOnNavigate (UX-F1, USE-01)', () => {
  it('leaves the first load alone, then scrolls to the top on a new path', async () => {
    renderApp(<Pages />, { path: A });
    expect(scrollTo).not.toHaveBeenCalled();
    await click(NEXT);
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 0);
  });

  it('leaves a change to the query alone (filters and tabs keep their place)', async () => {
    renderApp(<Pages />, { path: A });
    await click(TAB);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('scrolls on a replace to a new path (a redirect)', async () => {
    renderApp(<Pages />, { path: A });
    await click(REPLACE);
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 0);
  });

  it('leaves back to the browser', async () => {
    renderApp(<Pages />, { path: A });
    await click(NEXT);
    await click(BACK);
    screen.getByRole('link', { name: NEXT }); // back on /a
    expect(scrollTo).toHaveBeenCalledOnce(); // the push only
  });
});
