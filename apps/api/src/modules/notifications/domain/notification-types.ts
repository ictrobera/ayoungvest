import { NOTIFICATION_TYPES, type NotificationType } from '@ayoungvest/shared';

// The rules of each notification type in one place (PP1.4-S01, D-b, D-e, A-8). Every type has its
// translation key in `notifications:types.<type>` (S03). Self-notifications are never sent.

export type RetentionClass = 'default' | 'moderation';

export type NotificationRule = {
  /** Shown first and kept longer (TRS-05). */
  urgent: boolean;
  /** Unread notifications for the same target are grouped (likes only, D-b). */
  groupByTarget: boolean;
  /** Dropped when the target is gone (a like on a deleted post), instead of "no longer available". */
  dropWhenTargetMissing: boolean;
  retention: RetentionClass;
  /** The `data` keys this type may store: codes and IDs only, never free text (A-8). */
  dataKeys: readonly string[];
};

const plain: NotificationRule = {
  urgent: false,
  groupByTarget: false,
  dropWhenTargetMissing: false,
  retention: 'default',
  dataKeys: [],
};
const moderation: NotificationRule = {
  ...plain,
  urgent: true,
  retention: 'moderation',
  dataKeys: ['reasonCode', 'appealId'],
};

export const NOTIFICATION_RULES: Record<NotificationType, NotificationRule> = {
  'connection.requested': plain,
  'connection.accepted': plain,
  'comment.created': plain,
  'like.created': { ...plain, groupByTarget: true, dropWhenTargetMissing: true },
  'mention.created': plain,
  'project.join_requested': plain,
  'project.join_accepted': { ...plain, dataKeys: ['role'] },
  'project.invited': { ...plain, dataKeys: ['role'] },
  'moderation.content_removed': moderation,
  'moderation.account_restricted': moderation,
  'moderation.warning': moderation,
  'project.archived': plain,
  'project.deleted': plain,
  'project.restored': plain,
  'project.join_declined': plain,
  'project.join_request_closed': plain,
  'project.join_request_expiring': plain,
  'project.join_request_expired': plain,
  'project.member_removed': plain,
  'project.role_changed': { ...plain, dataKeys: ['role'] },
  'project.invitation_expired': plain,
  'project.ownership_offered': plain,
  'project.ownership_accepted': plain,
  'project.ownership_declined': plain,
  'project.ownership_offer_expired': plain,
  'content.removed_by_owner': plain,
  'content.comment_removed': plain,
  'project.featured': plain,
  'opportunity.source_not_permitted': plain,
  'report.reviewed_action_taken': plain,
  'report.reviewed_no_violation': plain,
  'moderation.content_hidden': moderation,
  'moderation.content_auto_hidden': moderation,
  'moderation.content_restored': { ...plain, dataKeys: ['reasonCode'] },
  'moderation.account_reinstated': { ...plain, dataKeys: ['reasonCode'] },
  'project.member_restricted': plain,
  'moderation.appeal_upheld': moderation,
  'moderation.appeal_overturned': moderation,
  'project.member_restricted_owner': plain,
  'project.ownership_inherited': plain,
};

/** Translation key of a type's text (checked against `notifications.json` in S03). */
export const notificationKey = (type: NotificationType) => `notifications:types.${type}`;

export const typesInRetention = (retention: RetentionClass): NotificationType[] =>
  NOTIFICATION_TYPES.filter((type) => NOTIFICATION_RULES[type].retention === retention);
