import { useEffect } from 'react';
import { useLocation } from 'react-router';

// Focus after navigation (P1.14 R4-F1, ACC-A-01, D-609). A link or button that navigates is
// unmounted with its page, so focus fell to <body>: a screen reader said nothing about the new
// page and a keyboard user started again from the top. After a path change, when the element
// that last had focus has gone (removed, or hidden: React hides the old page with display: none
// while a lazy page loads) and nothing else has focus, focus moves to <main id="main"
// tabIndex={-1}> (both layouts), without scrolling. A loss is looked for during WATCH_MS; once
// found, focus is restored as soon as <main> shows (it is hidden during that load too), for up to
// RESTORE_MS on a slow device. Focus that was never taken (a fresh page load) or let go on
// purpose (blur) is left alone, as is focus moved anywhere else.

const WATCH_MS = 2_000;
const RESTORE_MS = 10_000;
/** A timer, not animation frames: browsers pause those in a page that isn't visible. */
const TICK_MS = 50;

/** Removed from the page, or not rendered (checkVisibility is missing in jsdom: rendered). */
const gone = (el: Element) =>
  !el.isConnected || (typeof el.checkVisibility === 'function' && !el.checkVisibility());

// Module state, not component state: if the root remounts during a slow navigation, the path
// already seen and the element that had focus must survive it (one router per page).
// The watch's timer too: unmounting doesn't stop it; the next navigation replaces it, and it
// stops once the document is gone (R4-F4).
const state = {
  path: null as string | null,
  last: null as Element | null,
  timer: 0,
};

// Listened for from the module's load, for the life of the page: a listener added by the
// component would be removed by a remount, losing the focus seen just before it. (No document
// when imported by the prerender, which runs in Node.)
if (typeof document !== 'undefined') {
  document.addEventListener('focusin', (event) => {
    state.last = event.target instanceof Element ? event.target : null;
  });
}

/** Forgets the path and focus seen (tests render a fresh router each time). */
export function resetFocusOnNavigate() {
  window.clearTimeout(state.timer);
  state.path = null;
  state.last = null;
}

export function FocusOnNavigate() {
  const { pathname } = useLocation();

  useEffect(() => {
    const previous = state.path;
    state.path = pathname;
    if (previous === null || previous === pathname) return;
    window.clearTimeout(state.timer);
    const start = performance.now();
    // The router navigates in a transition: the old page, with the focused link, can stay on
    // screen a moment after the path changed. Focus still there hasn't moved yet.
    const origin = document.activeElement;
    // Set when focus is found lost to an element that went away; cleared once <main> has it, so a
    // hidden <main> is focused again when it shows, and a later blur is left alone.
    let restoring = false;
    const check = () => {
      // The page is gone (a test's jsdom torn down while the watch ran on): nothing to focus.
      if (typeof document === 'undefined') return;
      const main = document.getElementById('main');
      const active = document.activeElement;
      const lost = !active || active === document.body;
      if (lost && (restoring || (state.last && gone(state.last)))) {
        restoring = true;
        main?.focus({ preventScroll: true });
        if (main && document.activeElement === main) restoring = false;
      } else if (!lost && active !== main && active !== origin) {
        return;
      }
      const elapsed = performance.now() - start;
      if (elapsed < WATCH_MS || (restoring && elapsed < RESTORE_MS)) {
        state.timer = window.setTimeout(check, TICK_MS);
      }
    };
    state.timer = window.setTimeout(check, 0);
  }, [pathname]);
  return null;
}
