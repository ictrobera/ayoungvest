import { useEffect, useRef } from 'react';

import { useSession } from './useSession';

import { setUserLocale } from '@/shared/i18n';

// Passes the signed-in user's saved locale to the language detector (PM0.3-S03 hook point) when it
// changes (sign-in, sign-out, a new setting); a visitor's first load needs no re-detection.
export function SessionLocale() {
  const locale = useSession().data?.user?.locale ?? null;
  const previousRef = useRef<string | null>(null);
  useEffect(() => {
    if (locale === previousRef.current) return;
    previousRef.current = locale;
    setUserLocale(locale);
  }, [locale]);
  return null;
}
