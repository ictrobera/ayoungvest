import { useEffect, useRef, useState } from 'react';

/**
 * Open state for a lazily loaded Radix control that the user already asked to open (M0.3 bundle follow-up).
 * Opening in the first render (`defaultOpen`) raced with Radix's own close-on-blur/resize under
 * load; instead the control mounts closed, and in the next frame (after layout) its trigger takes
 * focus and it opens, as if clicked. Focus then returns to that trigger on close.
 */
export function useOpenAfterMount<T extends HTMLElement>(openOnMount: boolean) {
  const triggerRef = useRef<T>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!openOnMount) return;
    const frame = window.requestAnimationFrame(() => {
      triggerRef.current?.focus();
      setOpen(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [openOnMount]);
  return { triggerRef, open, setOpen };
}
