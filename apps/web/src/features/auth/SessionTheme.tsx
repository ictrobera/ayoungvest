import { useEffect, useRef } from 'react';

import { useSession } from './useSession';

import { useTheme } from '@/shared/theme/ThemeProvider';

// The server's theme wins at sign-in (PP1.3-S12, D-h): when the signed-in user's saved theme
// arrives or changes, it is applied and stored on this device, so the next load has no flash.
// Signing out changes nothing: the last theme stays on the device.
export function SessionTheme() {
  const saved = useSession().data?.user?.theme ?? null;
  const { setTheme } = useTheme();
  const previousRef = useRef<string | null>(null);
  useEffect(() => {
    if (saved === previousRef.current) return;
    previousRef.current = saved;
    if (saved) setTheme(saved);
  }, [saved, setTheme]);
  return null;
}
