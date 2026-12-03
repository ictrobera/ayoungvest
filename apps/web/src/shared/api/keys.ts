// TanStack Query key factory (PM0.3-S06/S07). Each feature adds one entry with the same shape, so
// invalidation can target a whole feature or one list:
//
//   projects: {
//     all: () => ['projects'] as const,
//     list: (params: ProjectListParams) => ['projects', 'list', params] as const,
//     detail: (id: string) => ['projects', 'detail', id] as const,
//   },
//
// `queryClient.invalidateQueries({ queryKey: keys.projects.all() })` then refreshes every projects
// query. Params objects must be serialisable (plain values only).
export const keys = {
  session: () => ['session'] as const,
  legalCurrent: (locale: string) => ['legal', 'current', locale] as const,
  myProfile: () => ['profile', 'me'] as const,
  /** My reports (PP1.11-S07a). */
  myReports: () => ['reports', 'mine'] as const,
  /** Account deletion and the other privacy pages (PP1.12-S06). */
  privacy: {
    deletionPreview: () => ['privacy', 'deletion-preview'] as const,
    settings: () => ['privacy', 'settings'] as const,
    consents: () => ['privacy', 'consents'] as const,
    exports: () => ['privacy', 'exports'] as const,
    requests: () => ['privacy', 'requests'] as const,
  },
  profile: (userId: string) => ['profile', 'id', userId] as const,
  /** The announcement banner for this viewer (PP1.13-S05b). */
  banner: {
    all: () => ['banner'] as const,
    current: (lang: string, viewer: string) => ['banner', lang, viewer] as const,
  },
  admin: {
    all: () => ['admin'] as const,
    /** Data requests, the retention review and restrictions (PP1.12-S07b). */
    dataRequests: (filters: Record<string, string>) => ['admin', 'data-requests', filters] as const,
    retentionReview: () => ['admin', 'retention-review'] as const,
    processingRestriction: (userId: string) => ['admin', 'processing-restriction', userId] as const,
    audit: (filters: Record<string, string>) => ['admin', 'audit', filters] as const,
    systemStatus: () => ['admin', 'system-status'] as const,
    settings: () => ['admin', 'settings'] as const,
    runtimeLimits: () => ['admin', 'runtime-limits'] as const,
    teamCap: (projectId: string) => ['admin', 'team-cap', projectId] as const,
    metrics: (range: { from: string; to: string; granularity: string; breakdown: string }) =>
      ['admin', 'metrics', range] as const,
    moderationMetrics: (range: {
      from: string;
      to: string;
      granularity: string;
      breakdown: string;
    }) => ['admin', 'moderation-metrics', range] as const,
    users: (filters: Record<string, string>) => ['admin', 'users', filters] as const,
    user: (id: string) => ['admin', 'user', id] as const,
    featured: () => ['admin', 'featured'] as const,
    searchAbuse: () => ['admin', 'search-abuse'] as const,
    /** IP blocks and search restrictions in force (PP1.11-S09c). */
    searchBlocks: () => ['admin', 'search-abuse', 'blocks'] as const,
    /** A moderation queue (PP1.11-S08a). */
    cases: (filters: Record<string, string>) => ['admin', 'cases', filters] as const,
    /** One case (PP1.11-S08b). */
    case: (id: string) => ['admin', 'case', id] as const,
    revisions: (href: string) => ['admin', 'revisions', href] as const,
    /** Appeals for reviewers (PP1.11-S09a). */
    appeals: (status: string) => ['admin', 'appeals', status] as const,
    selfReviews: () => ['admin', 'self-reviews'] as const,
    /** A person's moderation overview (PP1.11-S09b). */
    userModeration: (id: string) => ['admin', 'user-moderation', id] as const,
    curation: (filters: Record<string, string>) => ['admin', 'curation', filters] as const,
    curationListing: (id: string) => ['admin', 'curation-listing', id] as const,
    sources: () => ['admin', 'sources'] as const,
    verifications: (curatorId: string) => ['admin', 'verifications', curatorId] as const,
  },
  search: {
    all: () => ['search'] as const,
    people: (params: Record<string, string>) => ['search', 'people', params] as const,
    projects: (params: Record<string, string>) => ['search', 'projects', params] as const,
  },
  // The Opportunity Hub (PP1.10-S06).
  opportunities: {
    all: () => ['opportunities'] as const,
    list: (params: Record<string, string>) => ['opportunities', 'list', params] as const,
    preferences: () => ['opportunities', 'preferences'] as const,
    detail: (id: string) => ['opportunities', 'detail', id] as const,
    saved: () => ['opportunities', 'saved'] as const,
  },
  network: {
    all: () => ['network'] as const,
    status: (userId: string) => ['network', 'status', userId] as const,
    counts: (userId: string) => ['network', 'counts', userId] as const,
    mutuals: (userId: string) => ['network', 'mutuals', userId] as const,
    connections: () => ['network', 'connections'] as const,
    requests: (direction: 'incoming' | 'outgoing') => ['network', 'requests', direction] as const,
    following: () => ['network', 'following'] as const,
    followers: () => ['network', 'followers'] as const,
    blocked: () => ['network', 'blocked'] as const,
  },
  // Posts, the feed and mention suggestions (PP1.8).
  feed: {
    all: () => ['feed'] as const,
    home: () => ['feed', 'home'] as const,
    picks: () => ['feed', 'picks'] as const,
    activity: (userId: string) => ['feed', 'activity', userId] as const,
    updates: (projectId: string) => ['feed', 'updates', projectId] as const,
    post: (id: string) => ['feed', 'post', id] as const,
    mentions: (q: string) => ['feed', 'mentions', q] as const,
    comments: (type: string, id: string) => ['feed', 'comments', type, id] as const,
    replies: (id: string) => ['feed', 'replies', id] as const,
    likers: (type: string, id: string) => ['feed', 'likers', type, id] as const,
  },
  projects: {
    all: () => ['projects'] as const,
    detail: (id: string) => ['projects', 'detail', id] as const,
    mine: () => ['projects', 'mine'] as const,
    // Teams (PP1.7-S08).
    joinStatus: (id: string) => ['projects', 'join-status', id] as const,
    members: (id: string) => ['projects', 'members', id] as const,
    invitationsAll: (id: string) => ['projects', 'invitations', id] as const,
    invitations: (id: string, status: 'pending' | 'history') =>
      ['projects', 'invitations', id, status] as const,
    ownershipOffer: (id: string) => ['projects', 'ownership-offer', id] as const,
    // The invitee's side and profiles (PP1.7-S11).
    inbox: () => ['projects', 'inbox'] as const,
    inboxInvitations: () => ['projects', 'inbox', 'invitations'] as const,
    inboxOffers: () => ['projects', 'inbox', 'offers'] as const,
    ofProfile: (userId: string) => ['projects', 'of-profile', userId] as const,
    joinRequestsAll: (id: string) => ['projects', 'join-requests', id] as const,
    joinRequests: (id: string, status: 'pending' | 'history') =>
      ['projects', 'join-requests', id, status] as const,
  },
  notifications: {
    all: () => ['notifications'] as const,
    count: () => ['notifications', 'count'] as const,
    list: (unreadOnly: boolean) => ['notifications', 'list', { unreadOnly }] as const,
  },
};
