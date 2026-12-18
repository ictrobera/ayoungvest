import type { ProjectMetaDto } from '@ayoungvest/shared';

import { anonymousActor } from '../../../shared/application/actor.js';
import type { Cache, Storage } from '../../../shared/application/ports.js';

import type { LabelLookup, ProjectRecord, ProjectRepository } from './ports.js';
import type { ProjectService } from './project.service.js';

// Link previews (PP1.6-S08, SI-03, D-f, D-305 A-9, A-10): only a project a visitor could open as a
// summary (published, Public summary, visible, not deleted; archived ones too) is indexable, with
// its title, summary, main sector, stage (English labels) and a stable image link. Every other
// case, unknown and malformed ids included, gets one identical generic answer. Indexable answers
// are cached 5 minutes and the outbox handlers clear them when the project changes; the generic one
// isn't, so random ids add no cache rows (R1b-F2, D-627).

export const META_TTL_SEC = 300;
export const projectMetaKey = (id: string) => `project-meta:${id}`;
const GENERIC: ProjectMetaDto = {
  indexable: false,
  title: null,
  summary: null,
  primarySector: null,
  stage: null,
  imageUrl: null,
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const COVER_TTL_SEC = 600;

export class ProjectMetaService {
  constructor(
    private readonly deps: {
      projects: Pick<ProjectRepository, 'find'>;
      reads: Pick<ProjectService, 'views'>;
      cache: Cache;
      storage: Pick<Storage, 'getSignedUrl'>;
      labels: LabelLookup;
      /** The stable preview image link of a project (A-10). */
      imageUrl: (id: string) => string;
      /** The default preview image, for projects without a cover and every other case. */
      defaultImageUrl: string;
    },
  ) {}

  /** The project when a visitor would see its summary, else null. */
  private async previewable(raw: string): Promise<ProjectRecord | null> {
    const id = raw.toLowerCase();
    if (!UUID.test(id)) return null;
    const project = await this.deps.projects.find(id);
    if (!project) return null;
    const seen = (await this.deps.reads.views(anonymousActor, [project])).get(id);
    return seen === 'summary' ? project : null;
  }

  async get(raw: string): Promise<ProjectMetaDto> {
    const id = raw.toLowerCase();
    if (!UUID.test(id)) return GENERIC;
    const cached = await this.deps.cache.get<ProjectMetaDto>(projectMetaKey(id));
    if (cached) return cached;
    const project = await this.previewable(id);
    const { labels } = this.deps;
    const meta: ProjectMetaDto = project
      ? {
          indexable: true,
          title: project.title,
          summary: project.summary,
          primarySector: labels('sectors', project.primarySector),
          stage: labels('projectStages', project.stage),
          imageUrl: this.deps.imageUrl(project.id),
        }
      : GENERIC;
    if (meta.indexable) await this.deps.cache.set(projectMetaKey(id), meta, META_TTL_SEC);
    return meta;
  }

  /** Where the preview image link points now: a fresh cover link, or the default image. */
  async imageTarget(raw: string): Promise<string> {
    const project = await this.previewable(raw);
    const cover = project?.media.find((m) => m.id === project.coverMediaId);
    return cover
      ? this.deps.storage.getSignedUrl(cover.storageKey, COVER_TTL_SEC)
      : this.deps.defaultImageUrl;
  }

  /** Outbox handler body (at-least-once safe). */
  invalidate(id: string): Promise<void> {
    return this.deps.cache.del(projectMetaKey(id));
  }
}
