import { createBrowserRouter, type RouteObject } from 'react-router';

import { RequireAuth } from './guards/RequireAuth';
import { RequireRole } from './guards/RequireRole';
import { VisitorOnly } from './guards/VisitorOnly';
import { AdaptiveLayout } from './layouts/AdaptiveLayout';
import { AppLayout } from './layouts/AppLayout';
import { PublicLayout } from './layouts/PublicLayout';
import { RouteError } from './RouteError';
import { ROUTES } from './routes';

import { signInPath } from '@/features/auth/next-path';
import { setUnauthorizedHandler } from '@/shared/api/client';
import { ComingSoonPage } from '@/shared/components/ComingSoonPage';
import { NotFoundPage } from '@/shared/components/NotFoundPage';

// The R1 route tree (PM0.3-S06). Later phases replace a route's ComingSoonPage with the real page.
// Legal pages (PP1.1-S01): drafts (v0) show only in dev and test builds; production shows "Page
// not found" until a real version exists (D-199, D-229), like their hidden footer links. Guards are UX only; the API enforces access (C-1).

/** Route `handle`: marks the subtree behind RequireAuth, so a 401 there redirects to sign-in. */
type RouteHandle = { requiresAuth?: boolean };

const comingSoonPage = (titleKey: string) => <ComingSoonPage titleKey={titleKey} />;
const comingSoon = (path: string, titleKey: string): RouteObject => ({
  path,
  element: comingSoonPage(titleKey),
});

// The component gallery (PM0.3-S11, D-209): dev and test builds only. MODE is replaced at build
// time, so a production build has neither this route nor the gallery chunk (prod bundle scan).
const devRoutes: RouteObject[] =
  import.meta.env.MODE === 'production'
    ? []
    : [
        {
          path: '/dev/components',
          lazy: () =>
            import('@/dev/ComponentGalleryPage').then((m) => ({
              Component: m.ComponentGalleryPage,
            })),
        },
      ];

export const routes: RouteObject[] = [
  {
    errorElement: <RouteError />,
    children: [
      ...devRoutes,
      {
        element: <PublicLayout />,
        children: [
          // The interim landing (S10, D-207), a lazy chunk; members go to /home.
          {
            element: <VisitorOnly />,
            children: [
              {
                path: ROUTES.root,
                lazy: () =>
                  import('@/features/landing/pages/LandingPage').then((m) => ({
                    Component: m.LandingPage,
                  })),
              },
            ],
          },
          // Sign-in (PP1.1-S10): redirects members itself, to `next` or /home.
          {
            path: ROUTES.signIn,
            lazy: () =>
              import('@/features/auth/pages/SignInPage').then((m) => ({ Component: m.SignInPage })),
          },
          comingSoon(ROUTES.forgotPassword, 'auth:signIn.forgotPassword'), // the page is S12
          comingSoon(ROUTES.signUp, 'common:nav.signUp'),
        ],
      },
      {
        element: <AdaptiveLayout />,
        children: [
          comingSoon(ROUTES.projects, 'common:nav.marketplace'),
          comingSoon(ROUTES.opportunities, 'common:nav.opportunities'),
          ...['/legal/:doc', '/legal/:doc/:version'].map((path): RouteObject => ({
            path,
            lazy: () =>
              import('@/features/legal/pages/LegalDocumentPage').then((m) => ({
                Component: m.LegalDocumentPage,
              })),
          })),
          { path: '*', element: <NotFoundPage /> },
        ],
      },
      {
        element: <RequireAuth />,
        handle: { requiresAuth: true } satisfies RouteHandle,
        children: [
          {
            element: <AppLayout />,
            children: [
              comingSoon(ROUTES.home, 'common:nav.home'),
              comingSoon(ROUTES.network, 'common:nav.network'),
              comingSoon(ROUTES.notifications, 'common:nav.notifications'),
              comingSoon(ROUTES.profile, 'common:nav.profile'),
              comingSoon(ROUTES.settings, 'common:nav.settings'),
              comingSoon(ROUTES.newProject, 'common:nav.postProject'),
            ],
          },
          {
            element: <RequireRole role="admin" />,
            children: [
              {
                // A separate lazy chunk (PERF-04, plan §2.3); admin pages add their own routes.
                path: ROUTES.admin,
                lazy: () =>
                  import('./layouts/AdminLayout').then((m) => ({ Component: m.AdminLayout })),
                children: [
                  { index: true, element: comingSoonPage('common:nav.admin') },
                  { path: '*', element: comingSoonPage('common:nav.admin') },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
];

export function createAppRouter() {
  const router = createBrowserRouter(routes);
  // A 401 from the API (PM0.3-S07): on member routes go to sign-in with `next`; public routes
  // (e.g. /projects) stay where they are.
  setUnauthorizedHandler(() => {
    const { matches, location } = router.state;
    if (matches.some((match) => (match.route.handle as RouteHandle | undefined)?.requiresAuth)) {
      void router.navigate(signInPath(location.pathname + location.search), { replace: true });
    }
  });
  return router;
}
