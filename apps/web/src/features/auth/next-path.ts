import { ROUTES } from '@/app/routes';

// Where to go after signing in (PM0.3-S06): only a same-origin path is kept, so `next` can't be
// used as an open redirect; P1.1's sign-in page reuses this.

/** `path` if it is a same-origin path (starts with one `/`), else null. */
export function safeNextPath(path: string | null | undefined): string | null {
  if (!path || !path.startsWith('/') || path.startsWith('//') || path.startsWith('/\\'))
    return null;
  return path;
}

/** `/sign-in?next=<path>`, or plain `/sign-in` when the path isn't safe. */
export function signInPath(next: string): string {
  const safe = safeNextPath(next);
  return safe ? `${ROUTES.signIn}?next=${encodeURIComponent(safe)}` : ROUTES.signIn;
}
