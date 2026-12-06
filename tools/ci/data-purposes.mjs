// Purposes for the data inventory (PP1.14 R2, PRIV-01, D-606): why each table exists, how long its
// rows are kept, and which columns hold personal data and why. data-inventory.mjs renders this into
// docs/privacy/data-inventory.md; edit purposes here, never in the generated file.
//
// Personal = a column that identifies a person (an account ID, an email, an IP hash) or holds what a
// person wrote or chose about themselves. The other columns of a row that already points at a
// person (dates, statuses, counters) are covered by the table's purpose and aren't listed one by
// one. `notPersonal` lists the columns whose name looks personal but aren't (the generator's guess
// must be settled for every column it flags). Counsel reviews this file (R2).

const ACCOUNT =
  'Until the account is deleted: removed by the purge 7 days after the deletion is confirmed.';
const PSEUDO =
  'Kept after the account is deleted, with the person replaced by the pseudonymous ID.';
const MEMBER = 'The member it belongs to.';

/** @type {Record<string, { purpose: string, kept: string, personal?: Record<string, string>, notPersonal?: string[] }>} */
export const PURPOSES = {
  OutboxEvent: {
    purpose: 'Events between modules (send an email, re-index a profile) waiting to be handled.',
    kept: 'Deleted 30 days after it was handled (nightly retention).',
    personal: { payload: 'The IDs (sometimes an email address) the handler needs.' },
  },
  Job: {
    purpose:
      'Background work waiting or done (an email to send, an export to build), run by the job tick (PP1.14-H1).',
    kept: 'A completed job a day (an email at once); a failed one 30 days (an email 24 hours); then deleted by the tick.',
    personal: {
      payload: 'The IDs (sometimes an email address) the job needs.',
      dedupeKey: 'Can hold an email idempotency key or an export ID.',
      lastError: 'The error text, which may name the record that failed.',
    },
    notPersonal: ['name'],
  },
  Counter: {
    purpose:
      'Short-lived counters and flags (PP1.14-H2): rate limits, failed sign-ins and their lock, once-a-day activity flags, the email-sent marker.',
    kept: 'Until it expires (a minute to a day); expired rows deleted hourly.',
    personal: {
      key: 'An HMAC of an IP, email or account (never the raw value), or an account ID in the activity flag.',
    },
  },
  CacheEntry: {
    purpose:
      'Cached results (PP1.14-H2): profile and project link previews, blocks, unread counts, settings.',
    kept: 'Seconds to minutes until it expires; expired rows deleted hourly.',
    personal: {
      key: 'Can hold an account or project ID.',
      value: 'A cached copy of data kept elsewhere (a block list, a profile preview).',
    },
  },
  JobSchedule: {
    purpose: 'When each repeating job runs next (PP1.14-H1).',
    kept: 'One row per repeating job; replaced in place.',
    notPersonal: ['name'],
  },
  User: {
    purpose: 'The account: signing in, writing to the member, their settings.',
    kept: 'Until the account is deleted; then the row stays emptied (status deleted, a placeholder email, no password).',
    personal: {
      id: 'The account ID other tables point to (pseudonymous on its own).',
      email: 'Signing in and account emails (verification, reset, notices).',
      emailNormalized: 'Finding the account by email whatever its case.',
      passwordHash: 'Checking the password (Argon2id hash; the password itself is never stored).',
      emailVerifiedAt: 'Whether the member confirmed the address (ACC-03).',
      lastActiveAt: 'Activity metrics for the admin dashboard (counts only).',
    },
  },
  UserRole: {
    purpose: 'Staff roles (admin, moderator, curator).',
    kept: ACCOUNT,
    personal: { userId: MEMBER },
  },
  Session: {
    purpose: 'Signed-in sessions (SEC-03).',
    kept: 'Until signed out, or 30 days without use (expired rows deleted nightly).',
    personal: {
      userId: MEMBER,
      tokenHash: 'Recognizing the session cookie (SHA-256 hash only).',
      csrfToken: 'Protecting forms from cross-site requests.',
      ipHash: 'Showing and ending sessions; spotting abuse (salted hash, never the IP).',
      userAgent: 'Showing the member which device a session is on.',
    },
  },
  AuthToken: {
    purpose: 'Single-use email links: verification, password reset, deletion confirmation.',
    kept: 'Deleted 30 days after it was created (nightly retention).',
    personal: {
      userId: MEMBER,
      tokenHash: 'Checking the link (hash only).',
      payload: 'What the link changes, such as a new email address.',
    },
  },
  LegalDocument: {
    purpose: 'The published versions of the Terms, Privacy Notice and Code of Conduct.',
    kept: 'Permanently (the record of what members accepted).',
    notPersonal: ['url'],
  },
  Consent: {
    purpose: 'Which document version each member accepted, and the data-hosting consent (LEG-01).',
    kept: 'Kept after the account is deleted, as the legal record (IDs and versions only).',
    personal: { userId: MEMBER },
  },
  Profile: {
    purpose: 'The member’s profile, shown to others by their visibility choice.',
    kept: ACCOUNT,
    personal: {
      userId: MEMBER,
      displayName: 'Showing who the member is.',
      headline: 'Shown on the profile and in search.',
      bio: 'Shown on the profile.',
      statusLine: 'Shown on the profile (what the member is doing now).',
      countryCode: 'Shown on the profile; matching people and projects by place.',
      city: 'Shown on the profile; matching people and projects by place.',
      avatarKey: 'The profile photo in file storage.',
    },
  },
  ProfileTag: {
    purpose: 'Interests, sectors, "looking for" and "can help with" on a profile.',
    kept: ACCOUNT,
    personal: { profileId: MEMBER, code: 'Shown on the profile; matching people and projects.' },
  },
  ProfileLanguage: {
    purpose: 'Languages a member speaks.',
    kept: ACCOUNT,
    personal: { profileId: MEMBER, code: 'Shown on the profile.' },
  },
  Skill: {
    purpose: 'The list of skill names members pick from or add.',
    kept: 'Permanently (shared vocabulary, no person).',
    notPersonal: ['name', 'nameNormalized'],
  },
  ProfileSkill: {
    purpose: 'Skills on a profile.',
    kept: ACCOUNT,
    personal: { profileId: MEMBER, skillId: 'Shown on the profile; matching people and projects.' },
  },
  ProfileLink: {
    purpose: 'Links on a profile.',
    kept: ACCOUNT,
    personal: { profileId: MEMBER, url: 'Shown on the profile.' },
  },
  Experience: {
    purpose: 'Work experience on a profile.',
    kept: ACCOUNT,
    personal: {
      profileId: MEMBER,
      title: 'Shown on the profile.',
      organization: 'Shown on the profile.',
      countryCode: 'Shown on the profile.',
      description: 'Shown on the profile.',
    },
  },
  Education: {
    purpose: 'Education on a profile.',
    kept: ACCOUNT,
    personal: {
      profileId: MEMBER,
      institution: 'Shown on the profile.',
      qualification: 'Shown on the profile.',
      description: 'Shown on the profile.',
    },
  },
  Publication: {
    purpose: 'Research and publications on a profile.',
    kept: ACCOUNT,
    personal: {
      profileId: MEMBER,
      title: 'Shown on the profile.',
      url: 'Shown on the profile.',
      description: 'Shown on the profile.',
    },
  },
  UserActivityDay: {
    purpose: 'Days a member used the app, for the admin activity counts (P1.13).',
    kept: ACCOUNT,
    personal: { userId: MEMBER },
  },
  AuditEvent: {
    purpose: 'Append-only record of staff and security actions (who did what, when).',
    kept: 'Not deleted automatically: listed in the monthly retention review until counsel sets the period (3 years planned).',
    personal: {
      actorId: 'Who acted (accountability).',
      targetId: 'What or whom the action was about; may be an account ID.',
      reason: 'Why the action was taken.',
      metadata: 'Details of the action; IDs, never emails or passwords.',
    },
  },
  AuditChainHead: {
    purpose: 'The last link of the audit hash chain (tamper evidence).',
    kept: 'Permanently (no person).',
  },
  Notification: {
    purpose: 'In-app notifications.',
    kept: 'Deleted 90 days after they were created; moderation notices after 365 days.',
    personal: {
      userId: 'Who receives it.',
      actorId: 'Who caused it (shown in the notification).',
      targetId: 'What it is about.',
      data: 'The text details shown (a project title, a reason code).',
    },
  },
  NotificationActor: {
    purpose: 'Everyone behind a grouped notification ("Abebe and 3 others").',
    kept: 'With its notification.',
    personal: { actorId: 'Shown in the notification.' },
  },
  UserPreference: {
    purpose: 'Notification and other settings.',
    kept: ACCOUNT,
    personal: { userId: MEMBER, settings: 'The member’s choices.' },
  },
  Connection: {
    purpose: 'Connection requests and connections between members.',
    kept: ACCOUNT,
    personal: {
      requesterId: 'Who asked.',
      addresseeId: 'Who was asked.',
      note: 'The optional note with the request, shown to the person asked.',
    },
    notPersonal: ['noteStatus', 'addresseeFollowOptOut'],
  },
  ConnectionRequestLog: {
    purpose: 'Counting connection requests for the daily limit (SEC-05).',
    kept: ACCOUNT,
    personal: { requesterId: 'Whose limit it counts.' },
  },
  Follow: {
    purpose: 'Members following people and projects.',
    kept: ACCOUNT,
    personal: { followerId: 'Who follows.', targetId: 'Whom or what they follow.' },
  },
  Block: {
    purpose: 'Blocks between members (safety).',
    kept: ACCOUNT,
    personal: { blockerId: 'Who blocked.', blockedId: 'Who was blocked.' },
  },
  Project: {
    purpose: 'Projects members publish, shown by the visibility the team chose.',
    kept: 'Until the team deletes it (restorable for 30 days); on account deletion it moves to the next team member or is deleted.',
    personal: {
      ownerId: 'Who owns the project.',
      title: 'Shown on the project.',
      summary: 'Shown on the project.',
      problem: 'Written by the team; shown by visibility.',
      solution: 'Written by the team; shown by visibility.',
      targetUsers: 'Written by the team; shown by visibility.',
      evidence: 'Written by the team; shown by visibility.',
      countryCode: 'Where the project is; shown and used for matching.',
      city: 'Where the project is; shown and used for matching.',
    },
  },
  ProjectTag: { purpose: 'Sectors and other tags on a project.', kept: 'With the project.' },
  ProjectSkill: {
    purpose: 'Skills a project needs.',
    kept: 'With the project.',
    notPersonal: ['skillId'],
  },
  ProjectLink: {
    purpose: 'Links on a project.',
    kept: 'With the project.',
    notPersonal: ['url'],
  },
  ProjectMedia: {
    purpose: 'Files and images attached to a project.',
    kept: 'With the project.',
    personal: {
      uploadedBy: 'Who uploaded it.',
      filename: 'Shown with the file; may contain a name.',
    },
  },
  ProjectMember: {
    purpose: 'A project’s team and each member’s permission.',
    kept: ACCOUNT,
    personal: {
      userId: MEMBER,
      roleTitle: 'Shown on the team list.',
      contribution: 'Shown on the team list.',
    },
  },
  ProjectIpAck: {
    purpose: 'The IP notice a member acknowledged before publishing (PRJ-07).',
    kept: PSEUDO,
    personal: { userId: 'Who acknowledged.' },
  },
  ProjectRevision: {
    purpose: 'Which section of a project changed, and who changed it.',
    kept: `With the project. ${PSEUDO}`,
    personal: { editorId: 'Who edited.' },
  },
  ProjectJoinRequest: {
    purpose: 'Requests to join a project team.',
    kept: 'Removed 90 days after it was answered or closed (daily job), or when the account is deleted.',
    personal: {
      userId: 'Who asked.',
      roleTitle: 'The role asked for, shown to the team.',
      message: 'The message to the team.',
      declineNote: 'The optional note to the requester.',
      respondedBy: 'Who decided (never shown to the requester).',
    },
    notPersonal: ['messageStatus', 'declineNoteStatus', 'closeReason'],
  },
  ProjectInvitation: {
    purpose: 'Invitations to join a project team.',
    kept: 'Removed 90 days after it was answered or expired (daily job), or when the account is deleted.',
    personal: {
      inviteeId: 'Who was invited.',
      invitedBy: 'Who invited.',
      roleTitle: 'The role offered.',
    },
  },
  ProjectOwnershipOffer: {
    purpose: 'Offers to hand a project to another member.',
    kept: ACCOUNT,
    personal: { fromUserId: 'Who offered.', toUserId: 'Who was offered it.' },
  },
  Post: {
    purpose: 'Posts in the feed.',
    kept: 'Until the author deletes it (then 30 days, nightly retention), or the account is deleted.',
    personal: { authorId: 'Who wrote it.', body: 'What the member wrote.' },
    notPersonal: ['commentCount'],
  },
  PostMedia: {
    purpose: 'Images in posts and project updates.',
    kept: 'With the post or update; unattached uploads are removed after 24 hours.',
    personal: { uploaderId: 'Who uploaded it.' },
  },
  PostLink: {
    purpose: 'Links in posts.',
    kept: 'With the post.',
    personal: { url: 'Part of what the member wrote.' },
  },
  ProjectUpdate: {
    purpose: 'Progress updates on a project.',
    kept: 'Until deleted (then 30 days); on account deletion, kept under the pseudonymous ID unless the person chose to delete them.',
    personal: { authorId: 'Who wrote it.', body: 'What the member wrote.' },
    notPersonal: ['commentCount'],
  },
  Comment: {
    purpose: 'Comments on posts and updates.',
    kept: 'Until deleted (then 30 days), or the account is deleted.',
    personal: { authorId: 'Who wrote it.', body: 'What the member wrote.' },
  },
  Like: {
    purpose: 'Likes.',
    kept: ACCOUNT,
    personal: { userId: 'Who liked it.' },
  },
  Mention: {
    purpose: '@mentions, for notifications and the mention limits.',
    kept: 'With the post or comment; mentions of a deleted account are removed.',
    personal: { mentionedUserId: 'Who was mentioned.', authorId: 'Who mentioned them.' },
  },
  ContentRevision: {
    purpose: 'Earlier versions of edited posts and comments, for moderation.',
    kept: 'Deleted after 90 days, unless frozen as evidence for an open case.',
    personal: { body: 'What the member wrote before the edit.' },
  },
  FeaturedProject: {
    purpose: 'Projects an admin featured.',
    kept: `Until unpinned. ${PSEUDO}`,
    personal: { pinnedBy: 'Which admin pinned it.' },
  },
  SearchDocument: {
    purpose: 'The search index of profiles and projects.',
    kept: 'Removed as soon as the profile or project is hidden or deleted.',
    personal: {
      entityId: 'The profile or project indexed.',
      publicText: 'The searchable words visitors may see.',
      memberText: 'The searchable words members may see.',
    },
  },
  SearchAbuseEvent: {
    purpose: 'Search limit hits, so admins can stop scraping (P1.9).',
    kept: `Deleted after 90 days. ${PSEUDO}`,
    personal: {
      subjectKey: 'Who hit the limit (account ID or IP hash).',
      userId: MEMBER,
      ipHash: 'Salted hash of the IP, never the IP.',
    },
  },
  EmailInviteAttempt: {
    purpose: 'Invitations by email, to limit guessing which emails have accounts (P1.9).',
    kept: 'Deleted after 90 days.',
    personal: { inviterId: 'Who invited.', emailHash: 'Hash of the email tried, never the email.' },
  },
  OpportunitySource: {
    purpose: 'Where opportunity listings come from, and their terms of use.',
    kept: `Permanently. ${PSEUDO}`,
    personal: { createdBy: 'Which curator added it.' },
    notPersonal: ['name', 'termsUrl', 'termsNote'],
  },
  OpportunitySourceDomain: { purpose: 'Web domains of each source.', kept: 'With the source.' },
  Opportunity: {
    purpose: 'Opportunity listings (grants, programs, competitions) curated by staff.',
    kept: `Deleted 3 years after closing (nightly retention). ${PSEUDO}`,
    personal: {
      verifiedBy: 'Which curator verified it.',
      hiddenBy: 'Which curator hid it.',
      lastCheckedBy: 'Which curator last checked it.',
      createdBy: 'Which curator created it.',
      updatedBy: 'Which curator last edited it.',
    },
    notPersonal: [
      'title',
      'organizationName',
      'sourceUrl',
      'sourceUrlNormalized',
      'applicationUrl',
      'description',
      'publicationDate',
      'hiddenReason',
    ],
  },
  OpportunityVerification: {
    purpose: 'The record of each verification check (OPP-01).',
    kept: `With the listing. ${PSEUDO}`,
    personal: {
      curatorId: 'Which curator checked.',
      spotCheckedBy: 'Which curator spot-checked.',
      note: 'The curator’s note on the check.',
    },
  },
  OpportunityTag: {
    purpose: 'Sectors and eligibility tags on a listing.',
    kept: 'With the listing.',
  },
  SavedOpportunity: {
    purpose: 'Listings a member saved.',
    kept: ACCOUNT,
    personal: { userId: MEMBER },
  },
  ModerationCase: {
    purpose: 'A moderation case for a reported item (one open case per item).',
    kept: `Not deleted automatically (monthly retention review; 3 years planned, counsel to confirm). ${PSEUDO}`,
    personal: {
      targetId: 'What was reported; may be a profile.',
      targetOwnerId: 'Whose item it is.',
      resolvedBy: 'Which moderator closed it.',
    },
  },
  CaseSnapshot: {
    purpose: 'A copy of the reported content as it was, as evidence.',
    kept: 'With the case (evidence, D-e), also after the author’s account is deleted.',
    personal: {
      title: 'The reported content.',
      text: 'The reported content.',
      links: 'The reported content.',
      images: 'Copies of the reported images in private storage.',
    },
    notPersonal: ['contentHash'],
  },
  Report: {
    purpose: 'Reports of abuse, scams or IP concerns (TRS-01).',
    kept: `With the case. ${PSEUDO} The details of a closed case are erased then.`,
    personal: {
      reporterId: 'Who reported (never shown to the reported person).',
      targetId: 'What was reported.',
      details: 'What the reporter wrote.',
    },
    notPersonal: ['reason'],
  },
  ModerationAction: {
    purpose: 'Every moderation decision and its reason.',
    kept: `Not deleted automatically (monthly retention review). ${PSEUDO}`,
    personal: {
      actorId: 'Which moderator acted.',
      targetId: 'What the action was on.',
      subjectUserId: 'Whose account or content it affected.',
      reason: 'Why, shown to the person affected.',
      suggestionOverrideReason: 'Why the moderator didn’t follow the suggestion.',
    },
    notPersonal: ['reasonCode', 'reasonCategory'],
  },
  Appeal: {
    purpose: 'Appeals against moderation decisions.',
    kept: `With the action. ${PSEUDO} The message of a closed case is erased then.`,
    personal: {
      userId: 'Who appealed.',
      message: 'What the person wrote.',
      decidedBy: 'Which moderator decided.',
      decisionReason: 'Why, shown to the person.',
    },
  },
  AppealToken: {
    purpose: 'The single-use appeal link in a moderation email.',
    kept: 'Until used or expired (30 days); deleted with the account.',
    personal: { tokenHash: 'Checking the link (hash only).' },
  },
  UserSearchRestriction: {
    purpose: 'Temporary search limits on an account (abuse).',
    kept: 'Until it ends; deleted with the account.',
    personal: { userId: MEMBER, reason: 'Why (staff only).', createdBy: 'Which admin set it.' },
  },
  IpBlock: {
    purpose: 'Temporary search blocks by IP (abuse).',
    kept: 'Until it ends (at most 30 days).',
    personal: {
      ipHash: 'Salted hash of the IP, never the IP.',
      reason: 'Why (staff only).',
      createdBy: 'Which admin set it.',
    },
  },
  DataExport: {
    purpose: 'A member’s data export (PRF-09).',
    kept: 'The file is deleted 7 days after it is ready; the row on account deletion.',
    personal: { userId: MEMBER, storageKey: 'Where the ZIP is in private storage.' },
  },
  DataExportDownload: {
    purpose: 'Each download of an export (A-1).',
    kept: ACCOUNT,
    personal: { userId: 'Who downloaded it.' },
  },
  DataSubjectRequest: {
    purpose: 'Data-subject requests (restrict, object, correct, access, other; §5.3).',
    kept: `Kept as the legal record, text included. ${PSEUDO}`,
    personal: {
      userId: 'Who asked.',
      details: 'What the person asked.',
      handledBy: 'Which admin handled it.',
      resolution: 'The answer.',
    },
  },
  AccountDeletion: {
    purpose: 'An account deletion: request, grace period, purge (PRF-08).',
    kept: 'Kept to show the purge ran: the emptied account’s ID, dates and status; the cancel link is cleared.',
    personal: {
      userId: 'The account deleted.',
      cancelTokenHash: 'Checking the cancel link (hash only).',
      selection: 'Which updates the person chose to delete.',
    },
  },
  UserProcessingRestriction: {
    purpose: 'A restriction of processing an admin applied after a request (§5.3).',
    kept: ACCOUNT,
    personal: { userId: MEMBER, reason: 'Why (staff only).', appliedBy: 'Which admin applied it.' },
  },
  RetentionReviewRun: {
    purpose: 'Each monthly retention review (counts only).',
    kept: 'Permanently (no person).',
  },
  PlatformSetting: {
    purpose: 'Admin settings such as the banner.',
    kept: `Permanently. ${PSEUDO}`,
    personal: { updatedBy: 'Which admin changed it.' },
  },
  MetricDaily: {
    purpose: 'Daily counts for the admin metrics (no person; small counts shown as "<5").',
    kept: 'Permanently (no person).',
  },
  UserActivationEvent: {
    purpose: 'First actions after sign-up, for the activation metric (P1.13).',
    kept: ACCOUNT,
    personal: { userId: MEMBER },
  },
  BannerDismissal: {
    purpose: 'Which banners a member closed.',
    kept: ACCOUNT,
    personal: { userId: MEMBER },
  },
};
