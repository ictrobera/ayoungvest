import type { PlatformRole } from '../../src/shared/http/middleware/require-role.js';

// The authorization inventory (PP1.14-S01, SEC-01, D-594): who may call every /api/v1 route.
// authz-inventory.test.ts fails on a route missing here and on a line whose route is gone, then
// sends each route one request per actor and checks the answer against this line.
//
// Access: `pub` everyone; `member` any signed-in account; `verified` signed in with a confirmed
// email; `roles([...])` only those platform roles. Flags:
// - `recentAuth`: the password must have been re-entered recently (403 REAUTH_REQUIRED);
// - `session`: the request changes its own session (sign-out), so it gets a session of its own;
// - `ownerOnly`: also limited to the resource's owner, author or team (checked by the feature tests,
//   not here: random IDs answer 404). R1 checks these by hand (D-594 Q-2);
// - `selfOnly`: the ID in the path must be the caller's own (their notification, invitation, entry
//   or export). Also checked by the feature tests and listed for R1;
// - `signedLink`: only with a valid signed link, whoever asks (private files on disk, PP1.14-Y1):
//   the probe has none, so everyone gets 403 FORBIDDEN (files.disk.test.ts checks real links).
//
// Adding a route: add its line here (and its policy in rate-limit-attachment.test.ts if it has a
// rate limit). See docs/launch/security-automation.md.

export type Flag = 'recentAuth' | 'session' | 'ownerOnly' | 'selfOnly' | 'signedLink';
export type Role = Exclude<PlatformRole, 'member'>;
export type Access = 'public' | 'member' | 'verified' | readonly Role[];
export type Entry = { access: Access; flags: readonly Flag[] };

const pub = (...flags: Flag[]): Entry => ({ access: 'public', flags });
const member = (...flags: Flag[]): Entry => ({ access: 'member', flags });
const verified = (...flags: Flag[]): Entry => ({ access: 'verified', flags });
const roles = (list: readonly Role[], ...flags: Flag[]): Entry => ({ access: list, flags });

export const authzMatrix: Readonly<Record<string, Entry>> = {
  // files on disk (PP1.14-Y1): public files, and private ones behind a signed link (not a session)
  'GET /files/public/:prefix/:name': pub(),
  'GET /files/private/:prefix/:name': pub('signedLink'),

  // identity
  'GET /auth/session': pub(),
  'POST /auth/sign-out': pub('session'),
  'POST /auth/sign-up': pub(),
  'POST /auth/verify-email': pub(),
  'POST /auth/verification/resend': pub(),
  'POST /auth/sign-in': pub(),
  'POST /auth/password/forgot': pub(),
  'POST /auth/password/reset': pub(),
  'POST /auth/reauthenticate': member(),
  'POST /auth/password/change': member('recentAuth'),
  'GET /legal/current': pub(),
  'PATCH /me/settings': member(),

  // audit
  'GET /admin/audit-events': roles(['admin']),
  'GET /admin/audit-events/verify': roles(['admin']),

  // admin
  'GET /admin/users': roles(['moderator', 'admin']),
  'GET /admin/users/:id': roles(['moderator', 'admin']),
  'PUT /admin/users/:id/roles': roles(['admin'], 'recentAuth'),
  'GET /admin/settings': roles(['admin']),
  'PUT /admin/settings/:key': roles(['admin'], 'recentAuth'),
  'GET /banner': pub(),
  'POST /me/banner-dismissals/:bannerId': member(),
  'GET /admin/runtime-limits': roles(['admin']),
  'GET /admin/metrics': roles(['admin']),
  'GET /admin/metrics/export.csv': roles(['admin']),
  'GET /admin/system/status': roles(['admin']),
  'POST /admin/system/test-error': roles(['admin']),

  // network
  'PUT /blocks/:userId': verified(),
  'DELETE /blocks/:userId': verified(),
  'GET /me/blocks': member(),
  'POST /connections/requests': verified(),
  'POST /connections/requests/:id/accept': verified('selfOnly'),
  'POST /connections/requests/:id/decline': verified('selfOnly'),
  'DELETE /connections/requests/:id': verified('selfOnly'),
  'GET /connections/requests': member(),
  'GET /me/connection-status/:userId': member(),
  'DELETE /connections/:userId': verified(),
  'GET /users/:userId/network-counts': pub(),
  'GET /users/:userId/connections': member(),
  'GET /users/:userId/mutual-connections': member(),
  'PUT /follows/:targetType/:targetId': verified(),
  'DELETE /follows/:targetType/:targetId': verified(),
  'GET /me/following': member(),
  'GET /me/followers': member(),
  'DELETE /me/followers/:userId': verified(),

  // profiles
  'GET /profiles/:userId/meta': pub(),
  'GET /profiles/:userId': pub(),
  'GET /me/profile': member(),
  'PATCH /me/profile': member(),
  'POST /me/onboarding/complete': verified(),
  'GET /skills': member(),
  'POST /me/experiences': member(),
  'PUT /me/experiences/order': member(),
  'PATCH /me/experiences/:id': member('selfOnly'),
  'DELETE /me/experiences/:id': member('selfOnly'),
  'POST /me/educations': member(),
  'PUT /me/educations/order': member(),
  'PATCH /me/educations/:id': member('selfOnly'),
  'DELETE /me/educations/:id': member('selfOnly'),
  'POST /me/publications': member(),
  'PUT /me/publications/order': member(),
  'PATCH /me/publications/:id': member('selfOnly'),
  'DELETE /me/publications/:id': member('selfOnly'),
  'POST /me/avatar': member(),
  'DELETE /me/avatar': member(),

  // notifications
  'GET /notifications': member(),
  'GET /notifications/unread-count': member(),
  'POST /notifications/seen': member(),
  'POST /notifications/read-all': member(),
  'POST /notifications/read-all/undo': member(),
  'POST /notifications/:id/read': member('selfOnly'),

  // projects
  'GET /projects/:id/meta': pub(),
  'GET /projects/:id/og-image': pub(),
  'POST /projects/:id/publish': verified('ownerOnly'),
  'PUT /projects/:id/visibility': verified('ownerOnly'),
  'POST /projects/:id/archive': verified('ownerOnly'),
  'POST /projects/:id/unarchive': verified('ownerOnly'),
  'DELETE /projects/:id': verified('ownerOnly'),
  'POST /projects/:id/restore': verified('ownerOnly'),
  'POST /projects/:id/unpublish': verified('ownerOnly'),
  'PATCH /projects/:id/sections/:section': verified('ownerOnly'),
  'GET /projects/:id/followers': member('ownerOnly'),
  'POST /projects': verified(),
  'GET /projects/:id': pub(),
  'GET /me/projects': member(),
  'POST /projects/:id/media': verified('ownerOnly'),
  'DELETE /projects/:id/media/:mediaId': verified('ownerOnly'),
  'PUT /projects/:id/media/order': verified('ownerOnly'),
  'PUT /projects/:id/cover': verified('ownerOnly'),
  'GET /projects/:id/media/:mediaId/url': pub(),
  'GET /projects/:id/my-join-status': member(),
  'POST /projects/:id/join-requests': verified(),
  'GET /projects/:id/join-requests': member('ownerOnly'),
  'POST /projects/:id/join-requests/:rid/accept': verified('ownerOnly'),
  'POST /projects/:id/join-requests/:rid/decline': verified('ownerOnly'),
  'PUT /projects/:id/accepting-join-requests': verified('ownerOnly'),
  'DELETE /projects/:id/join-requests/:rid': verified('selfOnly'),
  'POST /projects/:id/invitations': verified('ownerOnly'),
  'POST /projects/:id/invitations/by-email': verified('ownerOnly'),
  'GET /projects/:id/invitations': member('ownerOnly'),
  'DELETE /projects/:id/invitations/:iid': verified('ownerOnly'),
  'GET /me/invitations': member(),
  'POST /invitations/:iid/accept': verified('selfOnly'),
  'POST /invitations/:iid/decline': verified('selfOnly'),
  'GET /projects/:id/members': pub(),
  'PATCH /projects/:id/members/:userId': verified('ownerOnly'),
  'DELETE /projects/:id/members/:userId': verified('ownerOnly'),
  'POST /projects/:id/ownership-offers': verified('recentAuth', 'ownerOnly'),
  'GET /projects/:id/ownership-offer': member('ownerOnly'),
  'DELETE /projects/:id/ownership-offers/:oid': verified('ownerOnly'),
  'GET /me/ownership-offers': member(),
  'POST /ownership-offers/:oid/accept': verified('recentAuth', 'selfOnly'),
  'POST /ownership-offers/:oid/decline': verified('selfOnly'),
  'GET /profiles/:userId/projects': pub(),
  'PUT /me/projects/:id/profile-visibility': verified('selfOnly'),
  'GET /admin/projects/:id/team-cap': roles(['admin']),
  'PUT /admin/projects/:id/team-cap': roles(['admin']),

  // content
  'GET /admin/content/:targetType/:targetId/revisions': roles(['moderator', 'admin']),
  'GET /admin/featured-projects': roles(['admin']),
  'PUT /admin/featured-projects/:projectId': roles(['admin']),
  'DELETE /admin/featured-projects/:projectId': roles(['admin']),
  'PUT /projects/:id/feature-opt-out': member('ownerOnly'),
  'GET /users/mention-search': member(),
  'GET /users/:id/activity': member(),
  'GET /feed': member(),
  'GET /feed/picks': member(),
  'PUT /likes/:targetType/:targetId': verified(),
  'DELETE /likes/:targetType/:targetId': verified(),
  'GET /likes/:targetType/:targetId/users': member(),
  'GET /comments': member(),
  'GET /comments/:id/replies': member(),
  'POST /comments': verified(),
  'PATCH /comments/:id': verified('ownerOnly'),
  'DELETE /comments/:id': verified('ownerOnly'),
  'POST /comments/:id/remove': verified('ownerOnly'),
  'POST /projects/:id/updates': verified('ownerOnly'),
  'GET /projects/:id/updates': member(),
  'PATCH /projects/:id/updates/:updateId': verified('ownerOnly'),
  'DELETE /projects/:id/updates/:updateId': verified('ownerOnly'),
  'POST /posts/media': verified(),
  'POST /posts': verified(),
  'GET /posts/:id': pub(),
  'PATCH /posts/:id': verified('ownerOnly'),
  'DELETE /posts/:id': verified('ownerOnly'),

  // search
  'GET /admin/search-abuse': roles(['admin']),
  'GET /search/people': member(),
  'GET /search/projects': pub(),

  // opportunities
  'GET /curation/opportunities': roles(['curator', 'admin']),
  'GET /curation/opportunities/:id': roles(['curator', 'admin']),
  'POST /curation/opportunities': roles(['curator', 'admin']),
  'PATCH /curation/opportunities/:id': roles(['curator', 'admin']),
  'POST /curation/opportunities/:id/mark-checked': roles(['curator', 'admin']),
  'POST /curation/opportunities/:id/publish': roles(['curator', 'admin']),
  'POST /curation/opportunities/:id/close': roles(['curator', 'admin']),
  'POST /curation/opportunities/:id/archive': roles(['curator', 'admin']),
  'POST /curation/opportunities/:id/hide': roles(['curator', 'admin']),
  'POST /curation/opportunities/:id/unhide': roles(['curator', 'admin']),
  'GET /curation/sources': roles(['curator', 'admin']),
  'GET /curation/sources/:id': roles(['curator', 'admin']),
  'POST /curation/sources': roles(['curator', 'admin']),
  'PATCH /curation/sources/:id': roles(['curator', 'admin']),
  'POST /curation/opportunities/:id/verify': roles(['curator', 'admin']),
  'POST /curation/opportunities/:id/unverify': roles(['curator', 'admin']),
  'GET /admin/opportunity-verifications': roles(['admin']),
  'POST /admin/opportunity-verifications/:id/spot-check': roles(['admin']),
  'GET /opportunities/:id/meta': pub(),
  'GET /sitemaps/opportunities.xml': pub(),
  'GET /opportunities': pub(),
  'GET /opportunities/:id': pub(),
  'GET /me/saved-opportunities': member(),
  'PUT /me/saved-opportunities/:id': member(),
  'DELETE /me/saved-opportunities/:id': member(),
  'GET /me/preferences/opportunities': member(),
  'PUT /me/preferences/opportunities': member(),

  // seo
  'GET /web/robots.txt': pub(),
  'GET /web/pages/:kind/:id': pub(), // only with WEB_DIST_DIR (Yegara, PP1.14-Y5)
  'GET /sitemaps/index.xml': pub(),
  'GET /sitemaps/profiles.xml': pub(),
  'GET /sitemaps/projects.xml': pub(),

  // moderation
  'POST /reports': verified(),
  'GET /me/reports': member(),
  'GET /moderation/users/:id': roles(['moderator', 'admin']),
  'GET /moderation/cases': roles(['curator', 'moderator', 'admin']),
  'GET /moderation/cases/:id': roles(['curator', 'moderator', 'admin']),
  'POST /moderation/cases/:id/actions': roles(['curator', 'moderator', 'admin']),
  'POST /moderation/users/:id/actions': roles(['moderator', 'admin']),
  'GET /admin/search-abuse/blocks': roles(['admin']),
  'POST /admin/search-abuse/ip-blocks': roles(['admin']),
  'DELETE /admin/search-abuse/ip-blocks/:ipHash': roles(['admin']),
  'POST /admin/users/:id/search-restriction': roles(['admin']),
  'DELETE /admin/users/:id/search-restriction': roles(['admin']),
  'GET /appeals/context': pub(),
  'POST /appeals': pub(),
  'GET /moderation/appeals': roles(['moderator', 'admin']),
  'POST /moderation/appeals/:id/decide': roles(['moderator', 'admin']),
  'GET /admin/appeals/self-reviews': roles(['admin']),
  'GET /moderation/metrics': roles(['moderator', 'admin']),

  // privacy
  'GET /me/account/deletion-preview': member(),
  'POST /me/account/delete-request': member('recentAuth'),
  'POST /account/delete-confirm': pub(),
  'POST /account/delete-cancel': pub(),
  'GET /me/data-requests': member(),
  'POST /me/data-requests': member(),
  'GET /admin/data-requests': roles(['admin']),
  'PATCH /admin/data-requests/:id': roles(['admin']),
  'GET /me/privacy': member(),
  'GET /me/consents': member(),
  'PATCH /me/privacy': member(),
  'GET /admin/users/:id/processing-restriction': roles(['admin']),
  'PUT /admin/users/:id/processing-restriction': roles(['admin'], 'recentAuth'),
  'DELETE /admin/users/:id/processing-restriction': roles(['admin'], 'recentAuth'),
  'GET /admin/retention-review': roles(['admin']),
  'GET /me/data-exports': member(),
  'POST /me/data-exports': member('recentAuth'),
  'GET /me/data-exports/:id/download': member('selfOnly'),

  // csp-reports
  'POST /csp-reports': pub(),

  // health
  'GET /health': pub(),
  'GET /health/live': pub(),
};
