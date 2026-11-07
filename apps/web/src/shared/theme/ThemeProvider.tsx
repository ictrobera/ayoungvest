import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

// Light/dark themes (PM0.3-S01, UI-04). The inline script in index.html applies the same choice
// before React loads, so there is no flash of the wrong theme; this provider keeps it in sync.

export type Theme = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

/** localStorage key for an explicit choice; P1.3 syncs it with the server-side setting. */
export const THEME_STORAGE_KEY = 'av:theme';
/** Browser UI colour per theme; must match `--background` in tokens.css and index.html. */
const THEME_COLOR: Record<ResolvedTheme, string> = { light: '#fbfaf7', dark: '#0e1311' };
const DARK_QUERY = '(prefers-color-scheme: dark)';

type ThemeContextValue = {
  theme: Theme;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: Theme) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

// Storage can be blocked (private mode, some in-app browsers): never let that throw.
function readStoredTheme(): Theme {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : 'system';
  } catch {
    return 'system';
  }
}

function storeTheme(theme: Theme): void {
  try {
    if (theme === 'system') window.localStorage.removeItem(THEME_STORAGE_KEY);
    else window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Not persisted; the choice still applies for this visit.
  }
}

const systemPrefersDark = () => window.matchMedia(DARK_QUERY).matches;

/**
 * Provides the current theme. Follows the OS preference while set to `system`, remembers an
 * explicit choice under `localStorage['av:theme']`, toggles the `dark` class on `<html>` and
 * updates `<meta name="theme-color">`.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(readStoredTheme);
  const [systemDark, setSystemDark] = useState<boolean>(systemPrefersDark);

  useEffect(() => {
    const query = window.matchMedia(DARK_QUERY);
    const onChange = (event: { matches: boolean }) => setSystemDark(event.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme: ResolvedTheme = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');
    // index.html has one theme-color per OS scheme; an explicit choice must win on both.
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
      meta.setAttribute('content', THEME_COLOR[resolvedTheme]);
    }
  }, [resolvedTheme]);

  const chooseTheme = useCallback((next: Theme) => {
    storeTheme(next);
    setTheme(next);
  }, []);

  const value = useMemo(
    () => ({ theme, resolvedTheme, setTheme: chooseTheme }),
    [theme, resolvedTheme, chooseTheme],
  );
  return <ThemeContext value={value}>{children}</ThemeContext>;
}

/** The current theme and a setter; must be used inside `ThemeProvider`. */
export function useTheme(): ThemeContextValue {
  const value = use(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside ThemeProvider');
  return value;
}
