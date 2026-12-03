// Admin console sections (PP1.2-S03, ADM-01). Later phases flip `available` when their pages ship
// (P1.10 opportunities, P1.11 moderation, P1.13 metrics and settings); unavailable sections are
// hidden, never shown as "Coming soon" (D-253 A-8). The server decides access; this only hides.

export type StaffRole = 'admin' | 'moderator' | 'curator';
export const STAFF_ROLES: readonly StaffRole[] = ['admin', 'moderator', 'curator'];
/** Who may open the Users section (route guard; read-only for moderators, D-255). */
export const USERS_ROLES: readonly StaffRole[] = ['admin', 'moderator'];
/** Sections only admins may open (route guards). */
export const ADMIN_ONLY: readonly StaffRole[] = ['admin'];
/** Who may curate the Opportunity Hub (PP1.10-S08). */
export const CURATION_ROLES: readonly StaffRole[] = ['curator', 'admin'];
/** Who may work the moderation queues (PP1.11-S08a). */
export const MODERATION_ROLES: readonly StaffRole[] = ['moderator', 'admin'];

export type AdminSection = {
  id: string;
  labelKey: string;
  path: string;
  /** Who may open it; at least one role, so a section can't be added without a rule. */
  roles: readonly [StaffRole, ...StaffRole[]];
  available: boolean;
};

export const ADMIN_SECTIONS: readonly AdminSection[] = [
  {
    id: 'users',
    labelKey: 'admin:nav.users',
    path: '/admin/users',
    roles: ['admin', 'moderator'],
    available: true,
  },
  {
    id: 'audit',
    labelKey: 'admin:nav.audit',
    path: '/admin/audit',
    roles: ['admin'],
    available: true,
  },
  // Featured projects (PP1.8-S18, PRJ-14).
  {
    id: 'featured',
    labelKey: 'admin:nav.featured',
    path: '/admin/featured',
    roles: ['admin'],
    available: true,
  },
  // Search abuse (PP1.9-S11, D-e): who hit the search limits; P1.11 adds actions.
  {
    id: 'searchAbuse',
    labelKey: 'admin:nav.searchAbuse',
    path: '/admin/search-abuse',
    roles: ['admin'],
    available: true,
  },
  {
    id: 'moderation',
    labelKey: 'admin:nav.moderation',
    path: '/admin/moderation',
    roles: ['moderator', 'admin'],
    // The moderation queues (PP1.11-S08a).
    available: true,
  },
  {
    id: 'opportunities',
    labelKey: 'admin:nav.opportunities',
    path: '/admin/opportunities',
    roles: ['curator', 'admin'],
    // The Opportunity Hub console (PP1.10-S08).
    available: true,
  },
  // Verifications and spot checks (PP1.10-S09c), admins only.
  {
    id: 'verifications',
    labelKey: 'admin:nav.verifications',
    path: '/admin/opportunities/verifications',
    roles: ['admin'],
    available: true,
  },
  // Its sources register (PP1.10-S09a, C-6).
  {
    id: 'sources',
    labelKey: 'admin:nav.sources',
    path: '/admin/opportunities/sources',
    roles: ['curator', 'admin'],
    available: true,
  },
  // Data requests and the retention review (PP1.12-S07b, SRS §5.2–5.3).
  {
    id: 'dataRequests',
    labelKey: 'admin:nav.dataRequests',
    path: '/admin/data-requests',
    roles: ['admin'],
    available: true,
  },
  {
    id: 'retentionReview',
    labelKey: 'admin:nav.retentionReview',
    path: '/admin/retention-review',
    roles: ['admin'],
    available: true,
  },
  {
    id: 'metrics',
    labelKey: 'admin:nav.metrics',
    path: '/admin/metrics',
    roles: ['admin'],
    // The metrics page (PP1.13-S04a).
    available: true,
  },
  {
    id: 'settings',
    labelKey: 'admin:nav.settings',
    path: '/admin/settings',
    roles: ['admin'],
    // Platform settings (PP1.13-S05a).
    available: true,
  },
];

/** The built sections the roles may open, in registry order. */
export function visibleSections(
  roles: readonly string[],
  sections: readonly AdminSection[] = ADMIN_SECTIONS,
): AdminSection[] {
  return sections.filter(
    (section) => section.available && section.roles.some((role) => roles.includes(role)),
  );
}

export const isStaff = (roles: readonly string[]) => STAFF_ROLES.some((r) => roles.includes(r));
