import { useCallback, useRef, useState, type ReactNode } from 'react';

import { ReauthDialog } from './components/ReauthDialog';

import { isApiError } from '@/shared/api/api-error';

// Sensitive actions (PP1.1-S13, SEC-03): `withReauth(action)` runs the action; when the API answers
// 403 REAUTH_REQUIRED it opens "Confirm it's you", and after a successful re-authentication runs
// the action once more. Cancel rejects with ReauthCancelledError. Render `dialog` once in the
// page. Reused by later sensitive settings (P1.12 deletion, ...).

export class ReauthCancelledError extends Error {
  override readonly name = 'ReauthCancelledError';
}

export function useReauth(): {
  withReauth: <T>(action: () => Promise<T>) => Promise<T>;
  dialog: ReactNode;
} {
  const [open, setOpen] = useState(false);
  const pendingRef = useRef<{ resolve: () => void; reject: (error: Error) => void } | null>(null);

  const withReauth = useCallback(async <T,>(action: () => Promise<T>): Promise<T> => {
    try {
      return await action();
    } catch (error) {
      if (!isApiError(error) || error.code !== 'REAUTH_REQUIRED') throw error;
    }
    await new Promise<void>((resolve, reject) => {
      pendingRef.current = { resolve, reject };
      setOpen(true);
    });
    return action(); // once; a second REAUTH_REQUIRED is shown as an error by the caller
  }, []);

  const settle = (confirmed: boolean) => {
    setOpen(false);
    const current = pendingRef.current;
    pendingRef.current = null;
    if (confirmed) current?.resolve();
    else current?.reject(new ReauthCancelledError('Re-authentication cancelled'));
  };

  return {
    withReauth,
    dialog: (
      <ReauthDialog open={open} onConfirmed={() => settle(true)} onCancel={() => settle(false)} />
    ),
  };
}
