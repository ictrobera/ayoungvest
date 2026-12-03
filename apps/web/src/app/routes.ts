// Path constants for nav and router (PM0.3-S05; A-11 confirmed in D-197). S06 builds the route
// tree from these. `/admin/*` will require admin auth (S06 guards, P1.x); `/dev/components`
// exists only in dev/test builds, never in production.
export const ROUTES = {
  root: '/',
  home: '/home',
  network: '/network',
  projects: '/projects', // Marketplace
  newProject: '/projects/new',
  editProject: '/projects/:id/edit',
  projectTeam: '/projects/:id/team',
  invitations: '/invitations',
  myProjects: '/projects/mine',
  project: '/projects/:id',
  post: '/posts/:id',
  opportunities: '/opportunities',
  savedOpportunities: '/opportunities/saved',
  notifications: '/notifications',
  profile: '/profile',
  userProfile: '/u/:param',
  editProfile: '/profile/edit',
  settings: '/settings',
  accountSettings: '/settings/account',
  preferences: '/settings/preferences',
  blockedMembers: '/settings/blocked',
  myReports: '/settings/reports',
  deleteAccount: '/settings/delete-account',
  privacySettings: '/settings/privacy',
  dataExport: '/settings/data-export',
  dataRequests: '/settings/data-requests',
  signIn: '/sign-in',
  signUp: '/sign-up',
  forgotPassword: '/forgot-password',
  resetPassword: '/reset-password',
  checkEmail: '/check-email',
  verifyEmail: '/verify-email',
  accountRestricted: '/account-restricted',
  deletionScheduled: '/account-deletion-scheduled',
  deleteConfirm: '/account/delete-confirm',
  deleteCancel: '/account/delete-cancel',
  appealByLink: '/appeal',
  appeal: '/appeals/:actionId',
  onboarding: '/onboarding',
  legalTerms: '/legal/terms',
  legalPrivacy: '/legal/privacy',
  legalConduct: '/legal/conduct',
  legalIp: '/legal/ip',
  featuredCriteria: '/about/featured',
  admin: '/admin',
  adminAudit: '/admin/audit',
  adminUsers: '/admin/users',
  adminUser: '/admin/users/:id',
  adminFeatured: '/admin/featured',
  adminSearchAbuse: '/admin/search-abuse',
  adminDataRequests: '/admin/data-requests',
  adminRetentionReview: '/admin/retention-review',
  adminMetrics: '/admin/metrics',
  adminSettings: '/admin/settings',
  adminRuntimeLimits: '/admin/settings/runtime-limits',
  adminTeamCaps: '/admin/settings/team-caps',
  adminModerationMetrics: '/admin/moderation/metrics',
  adminOpportunities: '/admin/opportunities',
  adminCurationReports: '/admin/opportunities/reports',
  adminModeration: '/admin/moderation',
  adminCase: '/admin/moderation/cases/:id',
  adminAppeals: '/admin/moderation/appeals',
  adminSelfReviews: '/admin/moderation/self-reviews',
  adminSources: '/admin/opportunities/sources',
  adminVerifications: '/admin/opportunities/verifications',
} as const;

/** The editor of one project (PP1.6-S09). */
export const projectEditPath = (id: string) => `/projects/${encodeURIComponent(id)}/edit`;
/** One post (PP1.8-S17). */
export const postPath = (id: string) => `/posts/${encodeURIComponent(id)}`;
/** One project. */
export const projectPath = (id: string) => `/projects/${encodeURIComponent(id)}`;
export const opportunityPath = (id: string) => `/opportunities/${encodeURIComponent(id)}`;
/** The team page of one project (PP1.7-S08). */
export const projectTeamPath = (id: string) => `/projects/${encodeURIComponent(id)}/team`;

// Paths for nav items of later releases. Not routed in R1; confirmed when the release is planned.
export const LATER_ROUTES = {
  messages: '/messages',
  mentors: '/mentors',
  lab: '/lab',
  challenges: '/challenges',
  mentor: '/mentor',
} as const;
