import { PROJECT_SECTIONS, projectSectionSchemas, type ProjectSection } from '@ayoungvest/shared';

import type { EventPublisher, TransactionRunner } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../../shared/domain/errors.js';
import { can } from '../domain/project.policy.js';

import type { ProjectRecord, ProjectRepository } from './ports.js';

// Saving one section of a project (PP1.6-S04, PRJ-04, UI-05, D-g, D-299 A-6). Under the row lock:
// the editor's team permission, read-only when archived, and the version the edit started from;
// a stale version answers 409 with the current values, so nothing is overwritten unseen. A save
// that changes nothing keeps the version. History: always on checkpoints, otherwise at most one
// entry per editor and section every 10 minutes.

declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    /** Search indexing (P1.9) and the preview cache (S06) listen. */
    /** `media`: files, their order or the cover changed (PP1.6-S07). */
    ProjectUpdated: { projectId: string; sections: (ProjectSection | 'media')[] };
  }
}

const HISTORY_GAP_MS = 10 * 60_000;
const FIELDS: Record<ProjectSection, readonly (keyof ProjectRecord)[]> = {
  basics: ['title', 'summary', 'type', 'stage', 'primarySector', 'extraSectors'],
  details: ['problem', 'solution', 'targetUsers', 'evidence'],
  location: ['countryCode', 'city'],
  tags: ['supportNeeded', 'impactTags'],
  skills: ['skills'],
  links: ['links'],
};

export const sectionValues = (p: ProjectRecord, section: ProjectSection) =>
  Object.fromEntries(FIELDS[section].map((field) => [field, p[field]])) as Record<string, unknown>;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export class ProjectSectionsService {
  constructor(
    private readonly deps: {
      projects: ProjectRepository;
      tx: TransactionRunner;
      events: EventPublisher;
      clock: Clock;
      newId: () => string;
    },
  ) {}

  async save(
    editor: Actor,
    id: string,
    section: string,
    body: { expectedVersion: number; fields: unknown; checkpoint?: boolean | undefined },
  ): Promise<ProjectRecord> {
    if (!(PROJECT_SECTIONS as readonly string[]).includes(section)) {
      throw new ValidationError({ section: ['UNKNOWN'] });
    }
    const name = section as ProjectSection;
    const parsed = projectSectionSchemas[name].safeParse(body.fields);
    if (!parsed.success) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        (fieldErrors[issue.path.map(String).join('.') || 'fields'] ??= []).push(issue.message);
      }
      throw new ValidationError(fieldErrors);
    }
    const { projects, tx, events, clock, newId } = this.deps;
    const me = editor.userId!;
    await tx.run(async (t) => {
      const project = await projects.lockAndRead(t, id);
      if (!project || project.deletedAt) throw new NotFoundError('PROJECT_NOT_FOUND');
      const permission = (await projects.memberships(me, [id])).get(id) ?? null;
      if (!permission) throw new NotFoundError('PROJECT_NOT_FOUND');
      if (!can.edit(permission)) throw new ForbiddenError();
      if (project.status === 'archived') throw new ConflictError('PROJECT_ARCHIVED');
      const version = project.sectionVersions[name] ?? 0;
      const before = sectionValues(project, name);
      if (body.expectedVersion !== version) {
        throw new ConflictError('EDIT_CONFLICT', { current: before, currentVersion: version });
      }
      const after = { ...before, ...(parsed.data as Record<string, unknown>) };
      const changed = Object.keys(after).filter((field) => !same(before[field], after[field]));
      if (changed.length === 0) return;
      const at = clock.now();
      const values = Object.fromEntries(changed.map((field) => [field, after[field]]));
      const versions = { ...project.sectionVersions, [name]: version + 1 };
      await projects.saveSection(t, id, name, values, versions, at);
      const last = await projects.lastRevisionAt(t, id, me, name);
      if (body.checkpoint || !last || at.getTime() - last.getTime() > HISTORY_GAP_MS) {
        await projects.appendRevision(t, {
          id: newId(),
          projectId: id,
          editorId: me,
          section: name,
          changedFields: Object.fromEntries(
            changed.map((field) => [field, { before: before[field], after: after[field] }]),
          ),
          at,
        });
      }
      await events.publish(t, {
        type: 'ProjectUpdated',
        payload: { projectId: id, sections: [name] },
      });
    });
    return (await projects.find(id))!;
  }
}
