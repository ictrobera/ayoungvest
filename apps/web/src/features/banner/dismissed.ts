// The banner this browser dismissed (PP1.13-S05b; D-559, D-584 answer 3): one ID, replaced by the
// next. Storage can be blocked (private windows, strict settings); then nothing is remembered and
// the banner shows again on the next visit, which is the safe way to fail.

const KEY = 'av:banner-dismissed';

export function readDismissed(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function rememberDismissed(id: string): void {
  try {
    window.localStorage.setItem(KEY, id);
  } catch {
    // Blocked storage: the banner shows again next time.
  }
}
