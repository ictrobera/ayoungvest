import type {
  EventPublisher,
  Storage,
  Tx,
  TransactionRunner,
} from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  PayloadTooLargeError,
  UnsupportedMediaTypeError,
  ValidationError,
} from '../../../shared/domain/errors.js';
import { checkMedia, downloadDisposition, type MediaKind } from '../domain/project-media-rules.js';
import { can } from '../domain/project.policy.js';

import type {
  DocumentInspector,
  MediaRecord,
  MediaUpload,
  ProjectImageProcessor,
  ProjectRecord,
  ProjectRepository,
} from './ports.js';
import type { ProjectService } from './project.service.js';

// Project files (PP1.6-S07, PRJ-04, PRJ-06, SI-03, A-8): editors add up to 10 images and 3
// documents, reorder them, delete them and pick an image as the cover. Images are re-encoded
// before they are stored; documents are kept as sent and always served as downloads. Files live
// in the private bucket; viewers get a link valid for 10 minutes after the same check as the
// project (the cover only, for visitors of a public summary).

const URL_TTL_SECONDS = 600;
const EXTENSIONS: Record<string, string> = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
};

export class ProjectMediaService {
  constructor(
    private readonly deps: {
      projects: ProjectRepository;
      reads: ProjectService;
      images: ProjectImageProcessor;
      documents: DocumentInspector;
      storage: Storage;
      tx: TransactionRunner;
      events: EventPublisher;
      clock: Clock;
      newId: () => string;
    },
  ) {}

  /** Locks an editable project for an editor and runs the step, with a history entry. */
  private async edit(
    editor: Actor,
    id: string,
    step: (t: Tx, project: ProjectRecord) => Promise<Record<string, unknown> | null>,
  ): Promise<void> {
    const { projects, tx, events, clock, newId } = this.deps;
    await tx.run(async (t) => {
      const project = await projects.lockAndRead(t, id);
      const permission = project
        ? ((await projects.memberships(editor.userId!, [id])).get(id) ?? null)
        : null;
      if (!project || project.deletedAt || !permission)
        throw new NotFoundError('PROJECT_NOT_FOUND');
      if (!can.edit(permission)) throw new ForbiddenError();
      if (project.status === 'archived') throw new ConflictError('PROJECT_ARCHIVED');
      const change = await step(t, project);
      if (!change) return;
      await projects.appendRevision(t, {
        id: newId(),
        projectId: id,
        editorId: editor.userId!,
        section: 'media',
        // IDs only, never file contents.
        changedFields: Object.fromEntries(
          Object.entries(change).map(([field, after]) => [field, { before: null, after }]),
        ),
        at: clock.now(),
      });
      await events.publish(t, {
        type: 'ProjectUpdated',
        payload: { projectId: id, sections: ['media'] },
      });
    });
  }

  private mediaOf(project: ProjectRecord, mediaId: string): MediaRecord {
    const media = project.media.find((m) => m.id === mediaId);
    if (!media) throw new NotFoundError('MEDIA_NOT_FOUND');
    return media;
  }

  async upload(editor: Actor, id: string, file: MediaUpload): Promise<MediaRecord> {
    const { projects, storage, clock, newId } = this.deps;
    // Outsiders are turned away before anything is processed or stored.
    if (!(await projects.memberships(editor.userId!, [id])).get(id)) {
      throw new NotFoundError('PROJECT_NOT_FOUND');
    }
    const prepared = await this.prepare(file);
    const media: MediaRecord = {
      id: newId(),
      kind: prepared.kind,
      storageKey: `projects/${id}-${newId()}.${prepared.extension}`,
      filename: file.filename.slice(0, 200) || `file.${prepared.extension}`,
      mime: prepared.mime,
      sizeBytes: prepared.body.length,
      width: prepared.width,
      height: prepared.height,
      position: 0,
    };
    await storage.put({
      bucket: 'private',
      key: media.storageKey,
      body: prepared.body,
      contentType: media.mime,
    });
    try {
      await this.edit(editor, id, async (t, project) => {
        const same = project.media.filter((m) => m.kind === media.kind);
        const check = checkMedia(
          media.kind,
          { mime: prepared.sentMime, filename: media.filename, sizeBytes: file.buffer.length },
          same.length,
        );
        if (!check.ok && check.code === 'MEDIA_LIMIT') throw new ConflictError('MEDIA_LIMIT');
        if (!check.ok) throw new UnsupportedMediaTypeError();
        media.position = Math.max(-1, ...project.media.map((m) => m.position)) + 1;
        await projects.addMedia(t, {
          ...media,
          projectId: id,
          uploadedBy: editor.userId!,
          at: clock.now(),
        });
        return { added: media.id };
      });
    } catch (error) {
      await storage.delete({ bucket: 'private', key: media.storageKey }); // nothing points to it
      throw error;
    }
    return media;
  }

  /** What is stored for an upload: a re-encoded image or the document as sent. */
  private async prepare(file: MediaUpload) {
    if (file.kind === 'pdf' || file.kind === 'zip') {
      const mime = this.deps.documents.documentType(file.buffer, file.kind);
      if (!mime) throw new UnsupportedMediaTypeError();
      // Office files are zips: measured unpacked, so a zip bomb is refused (PP1.14-S03, D-596).
      if (file.kind === 'zip') {
        const unpacked = await this.deps.documents.unpackedCheck(file.buffer);
        if (unpacked === 'too_large') throw new PayloadTooLargeError('DOCUMENT_TOO_LARGE_UNPACKED');
        if (unpacked === 'refused') throw new UnsupportedMediaTypeError();
      }
      return {
        kind: 'document' as MediaKind,
        mime,
        sentMime: mime,
        extension: EXTENSIONS[mime]!,
        body: file.buffer,
        width: null,
        height: null,
      };
    }
    const image = await this.deps.images.processImage(file.buffer);
    return {
      kind: 'image' as MediaKind,
      mime: 'image/webp',
      sentMime: `image/${file.kind}`,
      extension: 'webp',
      ...image,
    };
  }

  async remove(editor: Actor, id: string, mediaId: string): Promise<void> {
    let key = '';
    await this.edit(editor, id, async (t, project) => {
      key = this.mediaOf(project, mediaId).storageKey;
      await this.deps.projects.deleteMedia(t, mediaId);
      if (project.coverMediaId === mediaId) await this.deps.projects.setCover(t, id, null);
      return { removed: mediaId };
    });
    await this.deps.storage.delete({ bucket: 'private', key }); // after the commit
  }

  /** Every file of the project, in the new order. */
  async order(editor: Actor, id: string, mediaIds: readonly string[]): Promise<void> {
    await this.edit(editor, id, async (t, project) => {
      const current = project.media.map((m) => m.id).sort();
      if (
        new Set(mediaIds).size !== mediaIds.length ||
        [...mediaIds].sort().join() !== current.join()
      ) {
        throw new ValidationError({ mediaIds: ['MISMATCH'] });
      }
      await this.deps.projects.orderMedia(t, mediaIds);
      return { order: mediaIds };
    });
  }

  /** An image of the project, or null for no cover. */
  async setCover(editor: Actor, id: string, mediaId: string | null): Promise<void> {
    await this.edit(editor, id, async (t, project) => {
      if (mediaId && this.mediaOf(project, mediaId).kind !== 'image') {
        throw new ValidationError({ mediaId: ['NOT_IMAGE'] });
      }
      if (project.coverMediaId === mediaId) return null;
      await this.deps.projects.setCover(t, id, mediaId);
      return { cover: mediaId };
    });
  }

  /** A 10-minute link, after the project's own check; anything else answers like the project. */
  async url(viewer: Actor, id: string, mediaId: string) {
    const { view, project } = await this.deps.reads.get(viewer, id);
    const media = project.media.find((m) => m.id === mediaId);
    if (!media || (view === 'summary' && project.coverMediaId !== mediaId)) {
      throw new NotFoundError('PROJECT_NOT_FOUND');
    }
    const expiresAt = new Date(this.deps.clock.now().getTime() + URL_TTL_SECONDS * 1000);
    const url = await this.deps.storage.getSignedUrl(
      media.storageKey,
      URL_TTL_SECONDS,
      media.kind === 'document' ? { downloadAs: downloadDisposition(media.filename) } : {},
    );
    return { url, expiresAt: expiresAt.toISOString() };
  }
}
