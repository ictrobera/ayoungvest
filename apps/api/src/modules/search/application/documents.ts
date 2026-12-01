import { normalizeSearchText } from '@ayoungvest/shared';

// Search documents per audience (PP1.9-S01, NET-09, PRJ-09; D-f, A-1). One rule set decides who
// may find what, so search never shows text a reader can't see:
// - A profile is searchable only while its account is active and verified and it isn't deleted,
//   nor processing restricted or kept out by its "Show me in people search" switch (PP1.12-S05b).
//   Visitors may find public profiles; members find members-only ones too. Text: name, headline,
//   city, country, skills and tag labels; never the bio (A-1).
// - A project is searchable only when published or archived, not deleted, visible to moderation,
//   at Public summary or Members level; Invited only and Private projects never (your decision).
//   Visitors match summary fields of Public summary projects only; members also match problem,
//   solution and target users. Evidence and team names are never searchable.
// Anything else has no document (it is deleted from the index).

export type Audience = 'public' | 'members';
export type Labels = (group: string, code: string) => string;

export type SearchDocument = {
  /** Opportunities are built by the opportunities module (PP1.10-S04a). */
  entityType: 'profile' | 'project' | 'opportunity';
  entityId: string;
  audience: Audience;
  publicText: string;
  memberText: string;
  sortNewest: Date | null;
  sortActive: Date | null;
  sortFollowed: number;
  archived: boolean;
};

export type ProfileFacts = {
  userId: string;
  accountActive: boolean;
  emailVerified: boolean;
  deleted: boolean;
  /** Hidden or removed by moderators: out of search (PP1.11-S02c, D-459). */
  moderationVisible: boolean;
  /** Processing restricted, or "Show me in people search" off (PP1.12-S05b). */
  hiddenFromSearch: boolean;
  visibility: 'public' | 'members';
  displayName: string;
  headline: string | null;
  city: string | null;
  countryName: string | null;
  skills: string[];
  tags: { kind: string; code: string }[];
};

export type ProjectFacts = {
  projectId: string;
  status: string;
  visibility: string;
  deleted: boolean;
  moderationVisible: boolean;
  title: string;
  summary: string;
  stage: string;
  primarySector: string;
  sectors: string[];
  supportNeeded: string[];
  city: string | null;
  countryName: string | null;
  problem: string | null;
  solution: string | null;
  targetUsers: string | null;
  publishedAt: Date | null;
  lastActivityAt: Date;
  followersCount: number;
};

/** Profile tag kinds and their label groups (interests use the sector codes). */
const PROFILE_TAG_GROUP: Record<string, string> = {
  role: 'roles',
  interest: 'sectors',
  sector: 'sectors',
  looking_for: 'lookingFor',
  can_help_with: 'canHelpWith',
};

const join = (parts: readonly (string | null | undefined)[]) =>
  normalizeSearchText(parts.filter(Boolean).join(' '));

export function profileDocument(p: ProfileFacts, labels: Labels): SearchDocument | null {
  if (!p.accountActive || !p.emailVerified || p.deleted || !p.moderationVisible) return null;
  if (p.hiddenFromSearch) return null;
  const text = join([
    p.displayName,
    p.headline,
    p.city,
    p.countryName,
    ...p.skills,
    ...p.tags.map((t) => labels(PROFILE_TAG_GROUP[t.kind] ?? t.kind, t.code)),
  ]);
  const isPublic = p.visibility === 'public';
  return {
    entityType: 'profile',
    entityId: p.userId,
    audience: isPublic ? 'public' : 'members',
    publicText: isPublic ? text : '',
    memberText: text,
    sortNewest: null,
    sortActive: null,
    sortFollowed: 0,
    archived: false,
  };
}

const SEARCHABLE_STATUS = new Set(['published', 'archived']);
const SEARCHABLE_VISIBILITY = new Set(['public_summary', 'members']);

export function projectDocument(p: ProjectFacts, labels: Labels): SearchDocument | null {
  const eligible =
    SEARCHABLE_STATUS.has(p.status) &&
    SEARCHABLE_VISIBILITY.has(p.visibility) &&
    !p.deleted &&
    p.moderationVisible;
  if (!eligible) return null;
  const summary = [
    p.title,
    p.summary,
    ...[p.primarySector, ...p.sectors].map((code) => labels('sectors', code)),
    labels('projectStages', p.stage),
    p.city,
    p.countryName,
    ...p.supportNeeded.map((code) => labels('supportNeeded', code)),
  ];
  const isPublic = p.visibility === 'public_summary';
  return {
    entityType: 'project',
    entityId: p.projectId,
    audience: isPublic ? 'public' : 'members',
    publicText: isPublic ? join(summary) : '',
    memberText: join([...summary, p.problem, p.solution, p.targetUsers]),
    sortNewest: p.publishedAt,
    sortActive: p.lastActivityAt,
    sortFollowed: p.followersCount,
    archived: p.status === 'archived',
  };
}
