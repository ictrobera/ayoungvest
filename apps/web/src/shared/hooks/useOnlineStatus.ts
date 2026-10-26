import { useSyncExternalStore } from 'react';

// Whether the browser reports a network connection (PM0.3-S09), kept in sync with online/offline
// events. "Online" can still mean a failing network; requests surface their own errors (S07).

function subscribe(onChange: () => void): () => void {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

export function useOnlineStatus(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
}
