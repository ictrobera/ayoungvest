import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';

// Search state lives in the URL (PP1.9-S07, NET-09): a search survives a reload and can be shared.
// Only the given keys are read and written; others (such as ?tab=find) stay as they are. Changing
// anything but the page starts again at page 1.

/** `names` must be a constant (module-level) list. */
export function useSearchState<K extends string>(names: readonly K[]) {
  const [params, setParams] = useSearchParams();
  const values = useMemo(
    () =>
      Object.fromEntries(names.map((name) => [name, params.get(name) ?? ''])) as Record<K, string>,
    [names, params],
  );
  const update = useCallback(
    (patch: Partial<Record<K, string>>) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [name, value] of Object.entries(patch) as [K, string | undefined][]) {
            if (value) next.set(name, value);
            else next.delete(name);
          }
          if (!('page' in patch)) next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  return [values, update] as const;
}

/** The value after it has stopped changing for `ms` milliseconds (typing in a search box). */
export function useDebounced<T>(value: T, ms = 300): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
