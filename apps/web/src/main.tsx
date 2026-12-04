import './app/zod-config';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';

import './styles/index.css';

import { Providers } from './app/providers';
import { createAppRouter } from './app/router';
import { fetchSession } from './features/auth/useSession';
import { errorReporting } from './features/error-reporting/error-reporting';
import { keys } from './shared/api/keys';
import { queryClient } from './shared/api/query-client';
import { i18next, initI18n } from './shared/i18n';

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

// Error reporting listens from the start (off unless the build sets VITE_SENTRY_DSN, D-602).
errorReporting.start();

const i18nReady = initI18n();
// The session is asked for now, while the router loads the page's chunk, not after it: every
// signed-in page waits on it (PP1.14-S05b, PERF-01, D-598).
const sessionReady = queryClient.prefetchQuery({
  queryKey: keys.session(),
  queryFn: fetchSession,
  staleTime: Infinity,
});
const router = createAppRouter();

/**
 * `/` may arrive with the landing page already in #root (functions/index.ts, D-599). Rendering
 * over it at once would show the router's and the translations' loading states in its place, so
 * the app first waits until its own first render is the page: the route loaded, the session known
 * and the strings in. Three seconds at most; then it renders anyway.
 */
function whenReady(): Promise<unknown> {
  const routed = new Promise<void>((resolve) => {
    if (router.state.initialized) return resolve();
    const stop = router.subscribe((state) => {
      if (state.initialized) {
        stop();
        resolve();
      }
    });
  });
  const strings = i18nReady.then(() => i18next.loadNamespaces(['common']));
  const timeout = new Promise((resolve) => setTimeout(resolve, 3_000));
  return Promise.race([Promise.all([routed, sessionReady, strings]), timeout]);
}

const render = () =>
  createRoot(root).render(
    <StrictMode>
      <Providers>
        <RouterProvider router={router} />
      </Providers>
    </StrictMode>,
  );
if (root.dataset.prerendered) void whenReady().then(render, render);
else render();
