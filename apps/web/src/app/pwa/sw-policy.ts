// Where the service worker may run (PM0.3-S09, D-205): production builds only. Dev builds never get
// one (the plugin's dev mode is off), and test builds only when a test asks for it with `?sw=1`,
// so other browser tests aren't affected by caching. MODE is replaced at build time.
export function serviceWorkerAllowed(): boolean {
  if (import.meta.env.MODE === 'production') return true;
  return import.meta.env.MODE === 'test' && new URLSearchParams(window.location.search).has('sw');
}
