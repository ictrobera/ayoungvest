import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { Link, Route, Routes } from 'react-router';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { renderApp, setupAppTest } from '../test/render-app';

import { FocusOnNavigate } from './FocusOnNavigate';

beforeAll(setupAppTest);
afterEach(cleanup);

const frame = () =>
  act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));

// Test pages (not interface text): paths and names as values, out of the JSX.
const [A, B, X, C] = ['/a', '/b', '/x', '/c'];
const [NEXT, AGAIN, PAGE_B, FIELD] = ['Next', 'Again', 'Page B', 'Field'];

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

  it('keeps the focus a page set itself', async () => {
    renderApp(<Pages />, { path: '/x' });
    await act(async () => {
      fireEvent.click(screen.getByRole('link', { name: 'Again' }));
    });
    await frame();
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Field' }));
  });
});
