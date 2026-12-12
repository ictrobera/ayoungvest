import { createBrowserRouter, Outlet, type RouteObject } from 'react-router';

import { FocusOnNavigate } from './FocusOnNavigate';
import { RequireAuth } from './guards/RequireAuth';
import { RequireOnboarding } from './guards/RequireOnboarding';
import { RequireRole } from './guards/RequireRole';
import { VisitorOnly } from './guards/VisitorOnly';
import { AdaptiveLayout } from './layouts/AdaptiveLayout';
import { AppLayout } from './layouts/AppLayout';
import { PublicLayout } from './layouts/PublicLayout';
import { RouteError } from './RouteError';
import { ROUTES } from './routes';
import { ScrollOnNavigate } from './ScrollOnNavigate';

import {
  ADMIN_ONLY,
  CURATION_ROLES,
  MODERATION_ROLES,
  STAFF_ROLES,
  USERS_ROLES,
} from '@/features/admin/sections';
import { AnalyticsPageviews } from '@/features/analytics/AnalyticsPageviews';
import { signInPath } from '@/features/auth/next-path';
import { prefetchHomeFeed } from '@/features/feed/prefetch';
import { prefetchHub } from '@/features/opportunities/prefetch';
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

/**
 * Above every page: focus after navigation (R4-F1), the scroll reset on a new path (UX-F1) and the
 * analytics pageview counter (PP1.14-S07; off unless configured).
 */
function RootRoute() {
  return (
    <>
      <FocusOnNavigate />
      <ScrollOnNavigate />
      <AnalyticsPageviews />
      <Outlet />
    </>
  );
}

export const routes: RouteObject[] = [
  {
    element: <RootRoute />,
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
          {
            path: ROUTES.forgotPassword,
            lazy: () =>
              import('@/features/auth/pages/ForgotPasswordPage').then((m) => ({
                Component: m.ForgotPasswordPage,
              })),
          },
          {
            path: ROUTES.resetPassword,
            lazy: () =>
              import('@/features/auth/pages/ResetPasswordPage').then((m) => ({
                Component: m.ResetPasswordPage,
              })),
          },
          // Sign-up (PP1.1-S11): the data-hosting wording is a dev/test placeholder, so production
          // builds keep "Coming soon" until counsel's wording replaces it (D-229, D-245).
          import.meta.env.MODE === 'production'
            ? comingSoon(ROUTES.signUp, 'common:nav.signUp')
            : {
                path: ROUTES.signUp,
                lazy: () =>
                  import('@/features/auth/pages/SignUpPage').then((m) => ({
                    Component: m.SignUpPage,
                  })),
              },
          {
            path: ROUTES.checkEmail,
            lazy: () =>
              import('@/features/auth/pages/CheckEmailPage').then((m) => ({
                Component: m.CheckEmailPage,
              })),
          },
          // A suspended or banned person after sign-in, and the emailed appeal link (PP1.11-S10a).
          {
            path: ROUTES.accountRestricted,
            lazy: () =>
              import('@/features/auth/pages/AccountRestrictedPage').then((m) => ({
                Component: m.AccountRestrictedPage,
              })),
          },
          // Account deletion: the two email links and the sign-in prompt (PP1.12-S06b).
          {
            path: ROUTES.deleteConfirm,
            lazy: () =>
              import('@/features/privacy/pages/DeletionLinkPage').then((m) => ({
                Component: m.DeleteConfirmPage,
              })),
          },
          {
            path: ROUTES.deleteCancel,
            lazy: () =>
              import('@/features/privacy/pages/DeletionLinkPage').then((m) => ({
                Component: m.CancelDeletionPage,
              })),
          },
          {
            path: ROUTES.deletionScheduled,
            lazy: () =>
              import('@/features/privacy/pages/DeletionScheduledPage').then((m) => ({
                Component: m.DeletionScheduledPage,
              })),
          },
          {
            path: ROUTES.appealByLink,
            lazy: () =>
              import('@/features/appeals/pages/AppealPage').then((m) => ({
                Component: m.AppealPage,
              })),
          },
          {
            path: ROUTES.verifyEmail,
            lazy: () =>
              import('@/features/auth/pages/VerifyEmailPage').then((m) => ({
                Component: m.VerifyEmailPage,
              })),
          },
        ],
      },
      {
        element: <AdaptiveLayout />,
        children: [
          // The Marketplace (PP1.9-S10): members and visitors browse and search projects.
          {
            path: ROUTES.projects,
            lazy: () =>
              import('@/features/search/pages/ProjectsBrowsePage').then((m) => ({
                Component: m.ProjectsBrowsePage,
              })),
          },
          {
            // The Opportunity Hub (PP1.10-S06a), open to visitors. Its requests start during
            // navigation (PP1.14-S05b).
            path: ROUTES.opportunities,
            loader: ({ request }) => {
              prefetchHub(new URL(request.url));
              return null;
            },
            lazy: () =>
              import('@/features/opportunities/pages/OpportunitiesPage').then((m) => ({
                Component: m.OpportunitiesPage,
              })),
          },
          {
            // One listing (PP1.10-S07a), open to visitors.
            path: `${ROUTES.opportunities}/:id`,
            lazy: () =>
              import('@/features/opportunities/pages/OpportunityPage').then((m) => ({
                Component: m.OpportunityPage,
              })),
          },
          // Profiles (PP1.3-S11): visitors see public ones; the page picks what each viewer gets.
          {
            path: ROUTES.userProfile,
            lazy: () =>
              import('@/features/profile/pages/ProfilePage').then((m) => ({
                Component: m.ProfilePage,
              })),
          },
          // Project pages (PP1.6-S15): the same rule; the signed-in project pages above win by rank.
          {
            path: ROUTES.project,
            lazy: () =>
              import('@/features/projects/pages/ProjectPage').then((m) => ({
                Component: m.ProjectPage,
              })),
          },
          // How featured projects are chosen (PP1.8-S18, PRJ-14): open to everyone.
          {
            path: ROUTES.featuredCriteria,
            lazy: () =>
              import('@/features/about/pages/FeaturedCriteriaPage').then((m) => ({
                Component: m.FeaturedCriteriaPage,
              })),
          },
          // One post (PP1.8-S17): members see it; visitors get the sign-in prompt.
          {
            path: ROUTES.post,
            lazy: () =>
              import('@/features/feed/pages/PostPage').then((m) => ({
                Component: m.PostPage,
              })),
          },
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
            // Until onboarding is done, the first page of each app load is /onboarding (D-261).
            element: <RequireOnboarding />,
            children: [
              {
                element: <AppLayout />,
                children: [
                  // Saved opportunities (PP1.10-S07b): the member's own (a static path wins over
                  // /opportunities/:id).
                  {
                    path: ROUTES.savedOpportunities,
                    lazy: () =>
                      import('@/features/opportunities/pages/SavedOpportunitiesPage').then((m) => ({
                        Component: m.SavedOpportunitiesPage,
                      })),
                  },
                  // The home feed (PP1.8-S17). Its requests start during navigation (PP1.14-S05b).
                  {
                    path: ROUTES.home,
                    loader: () => {
                      prefetchHomeFeed();
                      return null;
                    },
                    lazy: () =>
                      import('@/features/feed/pages/HomeFeedPage').then((m) => ({
                        Component: m.HomeFeedPage,
                      })),
                  },
                  // Network (PP1.5-S07).
                  {
                    path: ROUTES.network,
                    lazy: () =>
                      import('@/features/network/pages/NetworkPage').then((m) => ({
                        Component: m.NetworkPage,
                      })),
                  },
                  // An appeal, signed in (PP1.11-S10a).
                  {
                    path: ROUTES.appeal,
                    lazy: () =>
                      import('@/features/appeals/pages/AppealPage').then((m) => ({
                        Component: m.AppealPage,
                      })),
                  },
                  // Notifications (PP1.4-S03).
                  {
                    path: ROUTES.notifications,
                    lazy: () =>
                      import('@/features/notifications/pages/NotificationsPage').then((m) => ({
                        Component: m.NotificationsPage,
                      })),
                  },
                  {
                    path: ROUTES.profile,
                    lazy: () =>
                      import('@/features/profile/pages/ProfilePage').then((m) => ({
                        Component: m.MyProfileRedirect,
                      })),
                  },
                  {
                    path: ROUTES.editProfile,
                    lazy: () =>
                      import('@/features/profile/pages/EditProfilePage').then((m) => ({
                        Component: m.EditProfilePage,
                      })),
                  },
                  // Settings (PP1.1-S13, D-247): the hub and the account section.
                  {
                    path: ROUTES.settings,
                    lazy: () =>
                      import('@/features/settings/pages/SettingsHubPage').then((m) => ({
                        Component: m.SettingsHubPage,
                      })),
                  },
                  {
                    path: ROUTES.accountSettings,
                    lazy: () =>
                      import('@/features/settings/pages/AccountSettingsPage').then((m) => ({
                        Component: m.AccountSettingsPage,
                      })),
                  },
                  {
                    path: ROUTES.blockedMembers,
                    lazy: () =>
                      import('@/features/network/pages/BlockedMembersPage').then((m) => ({
                        Component: m.BlockedMembersPage,
                      })),
                  },
                  // Privacy, data export and data requests (PP1.12-S07a).
                  {
                    path: ROUTES.privacySettings,
                    lazy: () =>
                      import('@/features/privacy/pages/PrivacySettingsPage').then((m) => ({
                        Component: m.PrivacySettingsPage,
                      })),
                  },
                  {
                    path: ROUTES.dataExport,
                    lazy: () =>
                      import('@/features/privacy/pages/DataExportPage').then((m) => ({
                        Component: m.DataExportPage,
                      })),
                  },
                  {
                    path: ROUTES.dataRequests,
                    lazy: () =>
                      import('@/features/privacy/pages/DataRequestsPage').then((m) => ({
                        Component: m.DataRequestsPage,
                      })),
                  },
                  {
                    // Delete account (PP1.12-S06a).
                    path: ROUTES.deleteAccount,
                    lazy: () =>
                      import('@/features/privacy/pages/DeleteAccountPage').then((m) => ({
                        Component: m.DeleteAccountPage,
                      })),
                  },
                  {
                    path: ROUTES.myReports,
                    lazy: () =>
                      import('@/features/reports/pages/MyReportsPage').then((m) => ({
                        Component: m.MyReportsPage,
                      })),
                  },
                  {
                    path: ROUTES.preferences,
                    lazy: () =>
                      import('@/features/settings/pages/PreferencesPage').then((m) => ({
                        Component: m.PreferencesPage,
                      })),
                  },
                  // Projects (PP1.6-S09): create a draft, then edit it.
                  {
                    path: ROUTES.newProject,
                    lazy: () =>
                      import('@/features/projects/pages/ProjectCreatePage').then((m) => ({
                        Component: m.ProjectCreatePage,
                      })),
                  },
                  {
                    path: ROUTES.myProjects,
                    lazy: () =>
                      import('@/features/projects/pages/MyProjectsPage').then((m) => ({
                        Component: m.MyProjectsPage,
                      })),
                  },
                  {
                    path: ROUTES.invitations,
                    lazy: () =>
                      import('@/features/projects/pages/InvitationsPage').then((m) => ({
                        Component: m.InvitationsPage,
                      })),
                  },
                  {
                    path: ROUTES.projectTeam,
                    lazy: () =>
                      import('@/features/projects/pages/ProjectTeamPage').then((m) => ({
                        Component: m.ProjectTeamPage,
                      })),
                  },
                  {
                    path: ROUTES.editProject,
                    lazy: () =>
                      import('@/features/projects/pages/ProjectEditPage').then((m) => ({
                        Component: m.ProjectEditPage,
                      })),
                  },
                  {
                    path: ROUTES.onboarding,
                    lazy: () =>
                      import('@/features/onboarding/pages/OnboardingWizard').then((m) => ({
                        Component: m.OnboardingWizard,
                      })),
                  },
                ],
              },
              {
                // Staff only (PP1.2-S03); each section adds its own role guard. A separate lazy chunk
                // (PERF-04, plan §2.3). The server decides access; this only hides (C-1).
                element: <RequireRole roles={STAFF_ROLES} />,
                children: [
                  {
                    path: ROUTES.admin,
                    lazy: () =>
                      import('./layouts/AdminLayout').then((m) => ({ Component: m.AdminLayout })),
                    children: [
                      {
                        index: true,
                        lazy: () =>
                          import('@/features/admin/pages/AdminHomePage').then((m) => ({
                            Component: m.AdminHomePage,
                          })),
                      },
                      {
                        element: <RequireRole roles={USERS_ROLES} bare />,
                        children: [
                          {
                            path: ROUTES.adminUsers,
                            lazy: () =>
                              import('@/features/admin/users/pages/AdminUsersPage').then((m) => ({
                                Component: m.AdminUsersPage,
                              })),
                          },
                          {
                            path: ROUTES.adminUser,
                            lazy: () =>
                              import('@/features/admin/users/pages/AdminUserDetailPage').then(
                                (m) => ({
                                  Component: m.AdminUserDetailPage,
                                }),
                              ),
                          },
                        ],
                      },
                      {
                        // One case (PP1.11-S08b): every staff role; the server decides which.
                        path: ROUTES.adminCase,
                        lazy: () =>
                          import('@/features/admin/moderation/pages/CaseDetailPage').then((m) => ({
                            Component: m.CaseDetailPage,
                          })),
                      },
                      {
                        // The moderation queues (PP1.11-S08a): moderators and admins.
                        element: <RequireRole roles={MODERATION_ROLES} bare />,
                        children: [
                          {
                            path: ROUTES.adminModeration,
                            lazy: () =>
                              import('@/features/admin/moderation/pages/ModerationQueuePage').then(
                                (m) => ({ Component: m.ModerationQueuePage }),
                              ),
                          },
                          {
                            // The queue's metrics (PP1.13-S04b): moderators and admins.
                            path: ROUTES.adminModerationMetrics,
                            lazy: () =>
                              import('@/features/admin/moderation/pages/ModerationMetricsPage').then(
                                (m) => ({ Component: m.ModerationMetricsPage }),
                              ),
                          },
                          {
                            // Appeals (PP1.11-S09a).
                            path: ROUTES.adminAppeals,
                            lazy: () =>
                              import('@/features/admin/moderation/pages/AppealsPage').then((m) => ({
                                Component: m.AppealsPage,
                              })),
                          },
                          {
                            // Self-reviews, admins only (PP1.11-S09a).
                            element: <RequireRole roles={ADMIN_ONLY} bare />,
                            children: [
                              {
                                path: ROUTES.adminSelfReviews,
                                lazy: () =>
                                  import('@/features/admin/moderation/pages/AppealsPage').then(
                                    (m) => ({ Component: m.SelfReviewsPage }),
                                  ),
                              },
                            ],
                          },
                        ],
                      },
                      {
                        // The Opportunity Hub console (PP1.10-S08): curators and admins.
                        element: <RequireRole roles={CURATION_ROLES} bare />,
                        children: [
                          {
                            path: ROUTES.adminOpportunities,
                            lazy: () =>
                              import('@/features/admin/curation/pages/CurationListPage').then(
                                (m) => ({ Component: m.CurationListPage }),
                              ),
                          },
                          {
                            // The curation queue (PP1.11-S08a); before /:id, like "sources".
                            path: ROUTES.adminCurationReports,
                            lazy: () =>
                              import('@/features/admin/moderation/pages/CurationReportsPage').then(
                                (m) => ({ Component: m.CurationReportsPage }),
                              ),
                          },
                          {
                            // Before /:id, so "sources" is never read as a listing.
                            path: ROUTES.adminSources,
                            lazy: () =>
                              import('@/features/admin/curation/pages/SourcesPage').then((m) => ({
                                Component: m.SourcesPage,
                              })),
                          },
                          {
                            path: `${ROUTES.adminOpportunities}/new`,
                            lazy: () =>
                              import('@/features/admin/curation/pages/CurationEditPage').then(
                                (m) => ({ Component: m.CurationEditPage }),
                              ),
                          },
                          {
                            path: `${ROUTES.adminOpportunities}/:id`,
                            lazy: () =>
                              import('@/features/admin/curation/pages/CurationEditPage').then(
                                (m) => ({ Component: m.CurationEditPage }),
                              ),
                          },
                        ],
                      },
                      {
                        element: <RequireRole roles={ADMIN_ONLY} bare />,
                        children: [
                          {
                            path: ROUTES.adminAudit,
                            lazy: () =>
                              import('@/features/admin/audit/pages/AuditLogPage').then((m) => ({
                                Component: m.AuditLogPage,
                              })),
                          },
                          {
                            path: ROUTES.adminFeatured,
                            lazy: () =>
                              import('@/features/admin/featured/FeaturedProjectsPage').then(
                                (m) => ({ Component: m.FeaturedProjectsPage }),
                              ),
                          },
                          {
                            // Verifications and spot checks (PP1.10-S09c), admins only.
                            path: ROUTES.adminVerifications,
                            lazy: () =>
                              import('@/features/admin/curation/pages/VerificationsPage').then(
                                (m) => ({ Component: m.VerificationsPage }),
                              ),
                          },
                          // Data requests and the retention review (PP1.12-S07b), admins only.
                          {
                            path: ROUTES.adminDataRequests,
                            lazy: () =>
                              import('@/features/admin/privacy/pages/DataRequestsAdminPage').then(
                                (m) => ({ Component: m.DataRequestsAdminPage }),
                              ),
                          },
                          {
                            path: ROUTES.adminRetentionReview,
                            lazy: () =>
                              import('@/features/admin/privacy/pages/RetentionReviewPage').then(
                                (m) => ({ Component: m.RetentionReviewPage }),
                              ),
                          },
                          // Platform settings (PP1.13-S05a), admins only.
                          {
                            path: ROUTES.adminSettings,
                            lazy: () =>
                              import('@/features/admin/settings/pages/SettingsPage').then((m) => ({
                                Component: m.SettingsPage,
                              })),
                          },
                          // Runtime limits and team caps (PP1.13-S05b), admins only.
                          {
                            path: ROUTES.adminRuntimeLimits,
                            lazy: () =>
                              import('@/features/admin/settings/pages/RuntimeLimitsPage').then(
                                (m) => ({ Component: m.RuntimeLimitsPage }),
                              ),
                          },
                          {
                            path: ROUTES.adminTeamCaps,
                            lazy: () =>
                              import('@/features/admin/settings/pages/TeamCapsPage').then((m) => ({
                                Component: m.TeamCapsPage,
                              })),
                          },
                          // ADM-02 metrics (PP1.13-S04a), admins only.
                          {
                            path: ROUTES.adminMetrics,
                            lazy: () =>
                              import('@/features/admin/metrics/pages/MetricsPage').then((m) => ({
                                Component: m.MetricsPage,
                              })),
                          },
                          {
                            path: ROUTES.adminSearchAbuse,
                            lazy: () =>
                              import('@/features/admin/search-abuse/SearchAbusePage').then((m) => ({
                                Component: m.SearchAbusePage,
                              })),
                          },
                        ],
                      },
                      { path: '*', element: <NotFoundPage /> },
                    ],
                  },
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
