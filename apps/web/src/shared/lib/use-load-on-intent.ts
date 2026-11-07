import { useEffect, useState } from 'react';

import { whenIdle } from './idle';

/**
 * For a control whose real implementation is a lazy chunk (M0.3 bundle follow-up): preloads it when the page is
 * idle or on the user's first intent (hover, focus, touch), and `activate()` swaps the light
 * stand-in for the real control. `load` must be a stable, module-level import function.
 */
export function useLoadOnIntent(load: () => Promise<unknown>) {
  const [active, setActive] = useState(false);
  useEffect(() => whenIdle(() => void load()), [load]);
  return {
    active,
    preload: () => void load(),
    activate: () => {
      void load();
      setActive(true);
    },
  };
}

/** Keys that open a combobox or menu button (Enter and Space would otherwise click it). */
export const OPEN_KEYS = new Set(['Enter', ' ', 'ArrowDown', 'ArrowUp']);
