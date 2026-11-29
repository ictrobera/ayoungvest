// Notification type codes (PP1.4-S01, NOT-01 R1 subset, TRS-05), shared by the API and the web.
// Each feature phase publishes the events that create them (P1.5, P1.7, P1.8, P1.11).

export const NOTIFICATION_TYPES = [
  'connection.requested',
  'connection.accepted',
  'comment.created',
  'like.created',
  'mention.created',
  'project.join_requested',
  'project.join_accepted',
  'project.invited',
  'moderation.content_removed',
  'moderation.account_restricted',
  'moderation.warning',
  // Project lifecycle, to the team (PP1.6-S06, D-302 A-7).
  'project.archived',
  'project.deleted',
  'project.restored',
  // Join requests (PP1.7-S02, D-b): the decline is neutral and names nobody.
  'project.join_declined',
  // PP1.7-S04 (D-b, D-e, D-g): closed requests, the owner's reminder, the expiry notice.
  'project.join_request_closed',
  'project.join_request_expiring',
  'project.join_request_expired',
  // Invitations and members (PP1.7-S05, D-f).
  'project.member_removed',
  'project.role_changed',
  'project.invitation_expired',
  // Ownership offers (PP1.7-S06, D-c).
  'project.ownership_offered',
  'project.ownership_accepted',
  'project.ownership_declined',
  'project.ownership_offer_expired',
  // Content (PP1.8-S06): a project owner or admin removed your update.
  'content.removed_by_owner',
  // A post's author or a project owner or admin removed your comment (PP1.8-S07).
  'content.comment_removed',
  // The AyoungVest team featured your project in new members' picks (PP1.8-S12).
  'project.featured',
  // A curator marked an opportunity source as not permitted; its open listings went back to
  // drafts (PP1.10-S03a, C-6). To the other curators.
  'opportunity.source_not_permitted',
  // Your report was reviewed (PP1.11-S03b, D-i): the same words for every item type, never
  // naming anyone or the action; a report rejected as abusive gets the second one (A-5).
  'report.reviewed_action_taken',
  'report.reviewed_no_violation',
  // The owner's notices (PP1.11-S04c, D-482): hidden by moderators, hidden automatically while
  // moderators review (D-473), and visible again; the reason code is in `data`.
  'moderation.content_hidden',
  'moderation.content_auto_hidden',
  'moderation.content_restored',
  // A suspension ended, by itself or lifted by a moderator (PP1.11-S05a, D-484).
  'moderation.account_reinstated',
  // A teammate was banned (PP1.11-S05b, D-487): to the project's owners and admins; the second
  // when the project passed to the reader.
  'project.member_restricted',
  'project.member_restricted_owner',
  // A shared project passed to the reader because its owner deleted their account (PP1.12-S03c).
  'project.ownership_inherited',
  // The appeal decision (PP1.11-S06b, D-493): the outcome only.
  'moderation.appeal_upheld',
  'moderation.appeal_overturned',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const isNotificationType = (value: string): value is NotificationType =>
  (NOTIFICATION_TYPES as readonly string[]).includes(value);
