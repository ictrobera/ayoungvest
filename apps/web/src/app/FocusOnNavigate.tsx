import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

// Focus after navigation (P1.14 R4-F1, ACC-A-01, D-609). A link or button that navigates is
// unmounted with its page, so focus fell to <body>: a screen reader said nothing about the new
// page and a keyboard user started again from the top. When the path changes and focus is lost,
// it moves to <main id="main" tabIndex={-1}> (both layouts), without scrolling. A lazy page can
// replace <main> once more while it loads, so this keeps watching for WATCH_MS: focus lost again
// goes to the new <main>; focus anywhere else (the page's own, or the person's) ends the watch.
// The first load is left alone.

const WATCH_MS = 2_000;

export function FocusOnNavigate() {
  const { pathname } = useLocation();
  const firstRef = useRef(true);
  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return;
    }
    const until = performance.now() + WATCH_MS;
    let frame = 0;
    const check = () => {
      const main = document.getElementById('main');
      const active = document.activeElement;
      if (!active || active === document.body) main?.focus({ preventScroll: true });
      else if (active !== main) return;
      if (performance.now() < until) frame = requestAnimationFrame(check);
    };
    frame = requestAnimationFrame(check);
    return () => cancelAnimationFrame(frame);
  }, [pathname]);
  return null;
}
