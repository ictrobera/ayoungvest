import type { ProjectDto, ProjectMediaDto, ProjectSummaryDto } from '@ayoungvest/shared';

import type { MediaRecord, ProjectRecord } from '../application/ports.js';

// Project answers (PP1.6-S03, PRJ-06, PRJ-14, PRJ-15): a summary for visitors of public-summary
// projects, everything for the rest. Only fields named here leave the API; the allow-list test
// runs every answer through `forbiddenKeys`. Files are listed without links; each link is asked
// for separately and lasts 10 minutes (S07).

export const toMediaDto = (m: MediaRecord): ProjectMediaDto => ({
  id: m.id,
  kind: m.kind,
  filename: m.filename,
  mime: m.mime,
  sizeBytes: m.sizeBytes,
  width: m.width,
  height: m.height,
  position: m.position,
});

export function toSummaryDto(p: ProjectRecord): ProjectSummaryDto {
  return {
    access: 'summary',
    id: p.id,
    title: p.title,
    summary: p.summary,
    type: p.type,
    stage: p.stage,
    primarySector: p.primarySector,
    extraSectors: p.extraSectors,
    countryCode: p.countryCode,
    city: p.city,
    supportNeeded: p.supportNeeded,
    // No name only when the owner's profile is gone with a deleted account (names are required).
    owner: { id: p.ownerId, displayName: p.ownerName, former: p.ownerName === '' },
    coverUrl: null,
    coverMediaId: p.coverMediaId,
    status: p.status,
    publishedAt: p.publishedAt?.toISOString() ?? null,
  };
}

export function toProjectDto(p: ProjectRecord, editor: boolean): ProjectDto {
  return {
    ...toSummaryDto(p),
    access: 'full',
    visibility: p.visibility,
    problem: p.problem,
    solution: p.solution,
    targetUsers: p.targetUsers,
    evidence: p.evidence,
    impactTags: p.impactTags,
    skills: p.skills,
    links: p.links,
    media: p.media.map(toMediaDto),
    acceptingJoinRequests: p.acceptingJoinRequests,
    ...(editor
      ? {
          sectionVersions: p.sectionVersions as NonNullable<ProjectDto['sectionVersions']>,
          featureOptOut: p.featureOptOut,
        }
      : {}),
  };
}
