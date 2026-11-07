import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../../test/render-app';
import { stubSession } from '../../../test/session';

import { AdminNav } from './AdminNav';

// The scrolling section nav (PP1.2-S03, D-254): labelled landmark, list of links, fades that show
// there is more to scroll to, and keyboard focus that scrolls the focused link into view.

let realResizeObserver: typeof ResizeObserver;
beforeAll(async () => {
  await setupAppTest();
  realResizeObserver = globalThis.ResizeObserver; // the stand-in from setupAppTest
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  // Swapped by hand: vi.unstubAllGlobals() would also drop the matchMedia stub from setupAppTest.
  globalThis.ResizeObserver = realResizeObserver;
});

/** jsdom has no layout: give the list a size and run ResizeObserver callbacks on observe. */
function fakeLayout({ scrollWidth, clientWidth }: { scrollWidth: number; clientWidth: number }) {
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(scrollWidth);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(clientWidth);
  globalThis.ResizeObserver = class {
    constructor(private readonly callback: () => void) {}
    observe() {
      this.callback();
    }
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

const fades = () => ({
  left: screen.getByTestId('admin-nav-more-left').className,
  right: screen.getByTestId('admin-nav-more-right').className,
});

describe('AdminNav', () => {
  it('is a labelled navigation landmark with a list of links (screen readers)', async () => {
    stubSession('admin');
    renderApp(<AdminNav />, { path: '/admin/audit' });
    const nav = await screen.findByRole('navigation', { name: 'Admin sections' });
    expect(within(nav).getByRole('list')).toBeTruthy();
    expect(within(nav).getByRole('link', { name: 'Audit log' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(screen.getByTestId('admin-nav-more-right').getAttribute('aria-hidden')).toBe('true');
  });

  it('shows a fade on the side that has more to scroll to', async () => {
    fakeLayout({ scrollWidth: 600, clientWidth: 300 });
    stubSession('admin');
    renderApp(<AdminNav />, { path: '/admin/audit' });
    const list = within(await screen.findByRole('navigation')).getByRole('list');
    expect(fades().right).toContain('opacity-100');
    expect(fades().left).toContain('opacity-0');
    act(() => {
      list.scrollLeft = 300;
      fireEvent.scroll(list);
    });
    expect(fades().left).toContain('opacity-100');
    expect(fades().right).toContain('opacity-0');
  });

  it('shows no fade when everything fits', async () => {
    fakeLayout({ scrollWidth: 300, clientWidth: 300 });
    stubSession('admin');
    renderApp(<AdminNav />, { path: '/admin/audit' });
    await screen.findByRole('navigation');
    expect(fades()).toEqual({
      left: expect.stringContaining('opacity-0'),
      right: expect.stringContaining('opacity-0'),
    });
  });

  it('scrolls a link into view when it gets keyboard focus', async () => {
    const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView');
    stubSession('admin');
    renderApp(<AdminNav />, { path: '/admin/audit' });
    const link = await screen.findByRole('link', { name: 'Audit log' });
    act(() => link.focus());
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
  });
});
