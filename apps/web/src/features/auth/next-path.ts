import { ROUTES } from '@/app/routes';

// Where to go after signing in (PM0.3-S06): only a same-origin path is kept, so `next` can't be
// used as an open redirect; P1.1's sign-in page reuses this.

// Browsers drop tabs and newlines from URLs and read a backslash as `/`, so `/<tab>/evil.example`
// would become `//evil.example`: control characters and backslashes are refused (R1-F2, D-604).
const UNSAFE = /[\u0000-\u001f\u007f\\]/;

/** `path` if it is a same-origin path (starts with one `/`), else null. */
export function safeNextPath(path: string | null | undefined): string | null {
  if (!path || !path.startsWith('/') || path.startsWith('//') || UNSAFE.test(path)) return null;
  return path;
}

/** `/sign-in?next=<path>`, or plain `/sign-in` when the path isn't safe. */
export function signInPath(next: string): string {
  const safe = safeNextPath(next);
  return safe ? `${ROUTES.signIn}?next=${encodeURIComponent(safe)}` : ROUTES.signIn;
}
