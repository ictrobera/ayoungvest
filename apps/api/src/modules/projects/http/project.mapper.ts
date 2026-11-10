import type { ProjectDto, ProjectSummaryDto } from '@ayoungvest/shared';

import type { ProjectRecord } from '../application/ports.js';

// Project answers (PP1.6-S03, PRJ-06, PRJ-14, PRJ-15): a summary for visitors of public-summary
// projects, everything for the rest. Only fields named here leave the API; the allow-list test
// runs every answer through `forbiddenKeys`. Cover images come with media (S05).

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
    owner: { id: p.ownerId, displayName: p.ownerName },
    coverUrl: null,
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
    ...(editor
      ? { sectionVersions: p.sectionVersions as NonNullable<ProjectDto['sectionVersions']> }
      : {}),
  };
}
