// Models with a user reference that are kept as they are when an account is deleted (PP1.12-S01),
// each with the reason. Every other such model must be claimed by an eraser (S02); the coverage
// test (`coverage.test.ts`) fails otherwise. A new table with personal data must be added to an
// eraser or, with a reason the founder approved, here.

export const RETAINED_MODELS: Readonly<Record<string, string>> = {
  AuditEvent: 'Append-only legal record (P1.2, D-251): account IDs only, never altered.',
  Consent:
    'Consent history kept as a legal record (P1.3 commitment, D-j): IDs and versions only, no profile data.',
};

/**
 * Models S02's erasers will cover (D-517): listed so the test passes in S01 and still fails for any
 * new unmapped table. S02 empties this list, and the test then requires it to be empty.
 */
export const PENDING_S02: readonly string[] = [
  // identity
  'User',
  'UserRole',
  'Session',
  'AuthToken',
  'UserActivityDay',
  'UserPreference',
  // profiles
  'Profile',
  'ProfileTag',
  'ProfileLanguage',
  'ProfileSkill',
  'ProfileLink',
  'Experience',
  'Education',
  'Publication',
  // notifications
  'Notification',
  'NotificationActor',
  // network
  'Connection',
  'ConnectionRequestLog',
  'Follow',
  'Block',
  // projects and teams
  'Project',
  'ProjectMedia',
  'ProjectMember',
  'ProjectIpAck',
  'ProjectRevision',
  'ProjectJoinRequest',
  'ProjectInvitation',
  'ProjectOwnershipOffer',
  'EmailInviteAttempt',
  'FeaturedProject',
  // content
  'Post',
  'PostMedia',
  'ProjectUpdate',
  'Comment',
  'Like',
  'Mention',
  // search (profile documents are keyed by entity, not account: S02's eraser removes them anyway)
  'SearchAbuseEvent',
  // opportunities
  'Opportunity',
  'OpportunitySource',
  'OpportunityVerification',
  'SavedOpportunity',
  // moderation (D-e, D-516)
  'ModerationCase',
  'Report',
  'ModerationAction',
  'Appeal',
  'UserSearchRestriction',
  'IpBlock',
  // privacy
  'DataExport',
  'DataExportDownload',
  'DataSubjectRequest',
  'AccountDeletion',
  'UserProcessingRestriction',
];
