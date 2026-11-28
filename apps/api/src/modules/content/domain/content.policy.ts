// Who may see, change and remove content (PP1.8-S02, NET-05, NET-07, PRJ-08, TRS-02; D-339).
// Everything is members-only: visitors never see a post, an update or a comment. Blocked pairs see
// nothing of each other's content (the same answer as a missing item). Authors edit and delete
// their own items; owners tidy their own spaces: a post's author removes comments on it, and the
// project owner or an admin removes updates and comments in the project. Team permissions and the
// project view are passed in by the services; the ranks match projects/domain/project.policy.ts.

export type TeamPermission = 'owner' | 'admin' | 'editor' | 'member' | null;
/** The view a reader has of the project (projects module): only `full` shows updates. */
export type ProjectView = 'full' | 'summary' | 'private' | 'none';
export type Moderation = 'visible' | 'hidden' | 'removed';

/** A signed-in, active member; null for visitors and suspended accounts. */
export type Reader = { userId: string } | null;

export type ContentFacts = {
  authorId: string;
  deleted: boolean;
  moderation: Moderation;
  /** Removed by the post author or the project team (tidy rights). */
  removed?: boolean;
};

const live = (item: ContentFacts) =>
  !item.deleted && !item.removed && item.moderation === 'visible';
const isAuthor = (reader: Reader, item: ContentFacts) =>
  !!reader && reader.userId === item.authorId;
/** Hidden or removed by moderators, and not gone otherwise (PP1.11-S02b). */
export const moderated = (item: ContentFacts) =>
  !item.deleted && !item.removed && item.moderation !== 'visible';
/** The author sees their own hidden or removed item, with the notice (D-459). */
const ownModerated = (reader: Reader, item: ContentFacts) =>
  moderated(item) && isAuthor(reader, item);
/** The author tries to change their item that moderators removed (D-467: a specific error). */
export const removedForAuthor = (reader: Reader, item: ContentFacts) =>
  isAuthor(reader, item) && !item.deleted && item.moderation === 'removed';
/** A removed item can be deleted or appealed, never edited (D-459, D-463). */
const editable = (reader: Reader, item: ContentFacts) =>
  isAuthor(reader, item) && !item.deleted && item.moderation !== 'removed';
const RANK = { owner: 3, admin: 2, editor: 1, member: 0 } as const;
const atLeast = (p: TeamPermission, min: keyof typeof RANK) => !!p && RANK[p] >= RANK[min];
const atLeastAdmin = (p: TeamPermission) => atLeast(p, 'admin');
const atLeastEditor = (p: TeamPermission) => atLeast(p, 'editor');

// --- Posts -------------------------------------------------------------------------------------

/** `blocked`: either the reader or the author blocks the other. */
export function canViewPost(reader: Reader, post: ContentFacts, blocked: boolean): boolean {
  return !!reader && !blocked && (live(post) || ownModerated(reader, post));
}

export const canEditPost = editable;
export const canDeletePost = (reader: Reader, post: ContentFacts) =>
  isAuthor(reader, post) && !post.deleted;

// --- Project updates ---------------------------------------------------------------------------

/**
 * Only readers with the full project (A-7: never visitors, even on Public summary projects). A
 * hidden or removed update: its author and the project's owner and admins (D-461).
 */
export function canViewUpdate(
  reader: Reader,
  update: ContentFacts,
  projection: ProjectView,
  blocked: boolean,
  permission: TeamPermission = null,
): boolean {
  if (!reader || projection !== 'full' || blocked) return false;
  if (live(update)) return true;
  return moderated(update) && (isAuthor(reader, update) || atLeastAdmin(permission));
}

/** Owners, admins and editors post updates. */
export const canPostUpdate = (permission: TeamPermission) => atLeastEditor(permission);

/** The author while still allowed to post; owners and admins edit any update. */
export function canEditUpdate(reader: Reader, update: ContentFacts, permission: TeamPermission) {
  if (!reader || update.deleted || update.removed || update.moderation === 'removed') return false;
  return atLeastAdmin(permission) || (isAuthor(reader, update) && atLeastEditor(permission));
}

/** Authors delete their own updates (also after leaving the team). */
export const canDeleteUpdate = (reader: Reader, update: ContentFacts) =>
  isAuthor(reader, update) && !update.deleted;

/** Owners and admins remove someone else's update (their own they delete). */
export const canRemoveUpdate = (reader: Reader, update: ContentFacts, permission: TeamPermission) =>
  !!reader && !isAuthor(reader, update) && atLeastAdmin(permission) && live(update);

// --- Comments ----------------------------------------------------------------------------------

/** Where a comment lives, with what the rules need about it. */
export type CommentTarget =
  | { type: 'post'; authorId: string; visible: boolean }
  | { type: 'project_update'; permission: TeamPermission; visible: boolean };

/**
 * A comment is seen where its target is seen, unless it is gone or blocked. `blocked` leaves out
 * teammates on the project, whose comments are folded away instead (`collapsedFor`).
 */
export const canViewComment = (
  reader: Reader,
  comment: ContentFacts,
  target: CommentTarget,
  blocked: boolean,
) => !!reader && target.visible && !blocked && (live(comment) || ownModerated(reader, comment));

export const canEditComment = (reader: Reader, comment: ContentFacts) =>
  editable(reader, comment) && !comment.removed;
export const canDeleteComment = (reader: Reader, comment: ContentFacts) =>
  isAuthor(reader, comment) && !comment.deleted && !comment.removed;

/** The post's author on their post; the project owner or an admin on the project's updates. */
export function canRemoveComment(reader: Reader, comment: ContentFacts, target: CommentTarget) {
  if (!reader || isAuthor(reader, comment) || !live(comment)) return false;
  return target.type === 'post'
    ? target.authorId === reader.userId
    : atLeastAdmin(target.permission);
}

/** Replies have one level: a reply to a reply is stored under the same top comment. */
export const replyParent = (parent: { id: string; parentId: string | null } | null) =>
  parent ? (parent.parentId ?? parent.id) : null;

/**
 * Teammates who blocked each other still share the project (P1.7): the blocker sees the other's
 * comments on the project's updates folded away, instead of hidden.
 */
export const collapsedFor = (readerBlockedAuthor: boolean, bothOnTeam: boolean) =>
  readerBlockedAuthor && bothOnTeam;
