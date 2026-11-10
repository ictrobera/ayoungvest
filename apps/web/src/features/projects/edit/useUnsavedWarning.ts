import { useEffect } from 'react';

// Leaving with unsaved changes (PP1.6-S09, UI-05): the browser asks first, in its own words. Until
// autosave arrives (S11) this covers closing the tab and reloading; links inside the app don't ask.

export function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
}
