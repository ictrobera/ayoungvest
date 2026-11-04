import { useEffect, useState } from 'react';

import { useFormat } from '@/shared/lib/useFormat';

// A lockout countdown (PP1.1-S10, reused by the re-authentication dialog in S13): set from
// Retry-After when the lock arrives, then one second less each second. `clock` is "m:ss" in the
// user's digits, for the approved "You can try again in {{time}}." message.

export function useCountdown(): {
  seconds: number;
  clock: string;
  start: (seconds: number) => void;
} {
  const { formatNumber } = useFormat();
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);
  const clock = `${formatNumber(Math.floor(seconds / 60))}:${formatNumber(seconds % 60, { minimumIntegerDigits: 2 })}`;
  return { seconds, clock, start: setSeconds };
}
