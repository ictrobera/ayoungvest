import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

// Search state lives in the URL (PP1.9-S07, NET-09): a search survives a reload and can be shared.
// Only the given keys are read and written; others (such as ?tab=find) stay as they are. Changing
// anything but the page starts again at page 1.
//
// Each update builds on the params it last wrote while the URL hasn't re-rendered yet (S11, D-614):
// react-router 8.5.3 hands setSearchParams' functional form the params of the last render, so two
// updates before a re-render (two filters changed at once) would each start from the same params
// and the second would undo the first. A write is keyed to the params it was built on; once a
// render brings new params, the key no longer matches and the URL is the base again.

/** `names` must be a constant (module-level) list. */
export function useSearchState<K extends string>(names: readonly K[]) {
  const [params, setParams] = useSearchParams();
  const values = useMemo(
    () =>
      Object.fromEntries(names.map((name) => [name, params.get(name) ?? ''])) as Record<K, string>,
    [names, params],
  );
  const writtenRef = useRef<{ from: URLSearchParams; next: URLSearchParams } | null>(null);
  const update = useCallback(
    (patch: Partial<Record<K, string>>) => {
      const base = writtenRef.current?.from === params ? writtenRef.current.next : params;
      const next = new URLSearchParams(base);
      for (const [name, value] of Object.entries(patch) as [K, string | undefined][]) {
        if (value) next.set(name, value);
        else next.delete(name);
      }
      if (!('page' in patch)) next.delete('page');
      writtenRef.current = { from: params, next };
      setParams(next, { replace: true });
    },
    [params, setParams],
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
