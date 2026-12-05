import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

// Focus after navigation (P1.14 R4-F1, ACC-A-01, D-609). A link or button that navigates is
// unmounted with its page, so focus fell to <body>: a screen reader said nothing about the new
// page and a keyboard user started again from the top. After a path change, when the element
// that last had focus has gone (removed, or hidden: React hides the old page with display: none
// while a lazy page loads) and nothing else has focus, focus moves to <main id="main"
// tabIndex={-1}> (both layouts), without scrolling. It keeps watching for WATCH_MS, since <main>
// itself is hidden once during that load. Focus that was never taken (a fresh page load) or let
// go on purpose (blur) is left alone, as is focus anywhere else.

const WATCH_MS = 2_000;

/** Removed from the page, or not rendered (checkVisibility is missing in jsdom: rendered). */
const gone = (el: Element) =>
  !el.isConnected || (typeof el.checkVisibility === 'function' && !el.checkVisibility());

export function FocusOnNavigate() {
  const { pathname } = useLocation();
  const firstRef = useRef(true);
  const lastRef = useRef<Element | null>(null);

  useEffect(() => {
    const remember = (event: FocusEvent) => {
      lastRef.current = event.target instanceof Element ? event.target : null;
    };
    document.addEventListener('focusin', remember);
    return () => document.removeEventListener('focusin', remember);
  }, []);

  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return;
    }
    const until = performance.now() + WATCH_MS;
    let frame = 0;
    // Set when focus is found lost to an element that went away; cleared once <main> has it, so a
    // hidden <main> is focused again when it shows, and a later blur is left alone.
    let restoring = false;
    const check = () => {
      const main = document.getElementById('main');
      const active = document.activeElement;
      const lost = !active || active === document.body;
      if (lost && (restoring || (lastRef.current && gone(lastRef.current)))) {
        restoring = true;
        main?.focus({ preventScroll: true });
        if (main && document.activeElement === main) restoring = false;
      } else if (!lost && active !== main) {
        return;
      }
      if (performance.now() < until) frame = requestAnimationFrame(check);
    };
    frame = requestAnimationFrame(check);
    return () => cancelAnimationFrame(frame);
  }, [pathname]);
  return null;
}
