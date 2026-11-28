import type { ProjectStatus, ProjectVisibility } from '@ayoungvest/shared';

// Who sees what of a project (PP1.6-S02, PRJ-06, D-b, D-c). The answer is one of four views:
// `full`, `summary` (visitors of public-summary projects), `private` (a member without access:
// no fields at all) or `none` (as if it didn't exist). Visitors never learn why: every non-public
// case answers the same. P1.7 adds team roles and invitations; P1.11 refines moderation.

export type ProjectView = 'full' | 'summary' | 'private' | 'none';
export type Permission = 'owner' | 'admin' | 'editor' | 'member';

export type ProjectFacts = {
  status: ProjectStatus;
  visibility: ProjectVisibility;
  deleted: boolean;
  moderation: 'visible' | 'hidden' | 'removed';
};

export type ViewerContext = {
  /** Signed in with an active account. */
  signedIn: boolean;
  /** The viewer's team permission, if they are on the team. */
  membership: Permission | null;
  /** Invited to the project (P1.7). */
  hasInvite: boolean;
  /** Either the viewer or the owner blocks the other (TRS-02). */
  blocked: boolean;
};

export function view(project: ProjectFacts, ctx: ViewerContext): ProjectView {
  if (project.deleted) return 'none'; // only the owner's restore list shows it (S04)
  // Removed by moderators: nothing for anyone, the team included (D-465; the team's placeholder
  // is served by ProjectService.get).
  if (project.moderation === 'removed') return 'none';
  if (ctx.membership) return 'full'; // drafts and archived projects too
  if (project.status === 'draft' || ctx.blocked || project.moderation !== 'visible') return 'none';
  switch (project.visibility) {
    case 'public_summary':
      return ctx.signedIn ? 'full' : 'summary';
    case 'members':
      return ctx.signedIn ? 'full' : 'none';
    case 'invited':
      if (!ctx.signedIn) return 'none';
      return ctx.hasInvite ? 'full' : 'private';
    case 'private':
      return ctx.signedIn ? 'private' : 'none';
  }
}

/** Visitors get one identical answer for every view but `summary` (D-b, A-5). */
export const visitorSees = (v: ProjectView) => (v === 'summary' ? 'summary' : 'sign_in');

const ROLES: Record<Permission, number> = { owner: 3, admin: 2, editor: 1, member: 0 };
const atLeast = (p: Permission | null, min: Permission) => !!p && ROLES[p] >= ROLES[min];

/** The team matrix (owner only in P1.6; P1.7 adds the others). */
export const can = {
  edit: (p: Permission | null) => atLeast(p, 'editor'),
  publish: (p: Permission | null) => atLeast(p, 'admin'),
  changeVisibility: (p: Permission | null) => atLeast(p, 'admin'),
  archive: (p: Permission | null) => atLeast(p, 'admin'),
  delete: (p: Permission | null) => p === 'owner',
  restore: (p: Permission | null) => p === 'owner',
};
