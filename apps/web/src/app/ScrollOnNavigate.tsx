import { useLayoutEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router';

// Scroll after navigation (P1.14 UX-F1, USE-01, D-641). The router never reset the scroll
// position, so a new page opened at the old page's offset, and Chrome's scroll anchoring then held
// the view at the bottom while the new page rendered above it: after "Save draft" the project
// editor opened 3,900 px below "Publish project" (usability pre-check P-2, D-640). A new path
// reached by a link or a redirect (push or replace) now starts at the top. Left alone: changes to
// the query only (search filters, tabs: the page stays where it is), back and forward (the
// browser restores the position), and the first load (a reload keeps its position).

/**
 * Module state, as in FocusOnNavigate: if the root remounts during a slow navigation, the path
 * already seen must survive it, or the scroll would be skipped.
 */
const state = { path: null as string | null };

/** Forgets the path seen (tests render a fresh router each time). */
export function resetScrollOnNavigate() {
  state.path = null;
}

export function ScrollOnNavigate() {
  const { pathname } = useLocation();
  const type = useNavigationType();

  useLayoutEffect(() => {
    const previous = state.path;
    state.path = pathname;
    if (previous === null || previous === pathname || type === 'POP') return;
    window.scrollTo(0, 0);
  }, [pathname, type]);
  return null;
}
