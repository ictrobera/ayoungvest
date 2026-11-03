import { lazy, Suspense, useSyncExternalStore } from 'react';

// Toasts on demand (M0.3 bundle follow-up): sonner and its <Toaster> load on the first `showToast()`, not on
// every page. `ToastHost` sits in the providers and mounts the Toaster once a toast is requested;
// `showToast` waits for it, so the first toast isn't lost.

type SonnerToast = (typeof import('sonner'))['toast'];

const Toaster = lazy(() => import('./sonner').then((m) => ({ default: m.Toaster })));

let requested = false;
const listeners = new Set<() => void>();
let markMounted: () => void = () => {};
const mounted = new Promise<void>((resolve) => {
  markMounted = resolve;
});

/** Called by the Toaster once it's mounted (see sonner.tsx). */
export function toasterMounted(): void {
  markMounted();
}

function request(): void {
  if (requested) return;
  requested = true;
  for (const listener of listeners) listener();
}

/** Shows a toast, e.g. `showToast((toast) => toast.success(t('…')))`. */
export async function showToast(show: (toast: SonnerToast) => void): Promise<void> {
  request();
  const [{ toast }] = await Promise.all([import('sonner'), mounted]);
  show(toast);
}

/** Mounts sonner's Toaster once the first toast is requested; place it once in the providers. */
export function ToastHost() {
  const isRequested = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => requested,
    () => false,
  );
  return isRequested ? (
    <Suspense fallback={null}>
      <Toaster />
    </Suspense>
  ) : null;
}
