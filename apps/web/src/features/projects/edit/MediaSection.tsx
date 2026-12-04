import type { ProjectDto, ProjectMediaDto } from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import { ArrowDownIcon, ArrowUpIcon, FileTextIcon, Trash2Icon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { deleteMedia, orderMedia, setCover, uploadMedia } from '../api';
import { useMediaChange, useMediaUrl } from '../hooks';

import { EditSection } from '@/features/profile/edit/EditSection';
import { isApiError } from '@/shared/api/api-error';
import { errorMessage } from '@/shared/api/error-messages';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { showToast } from '@/shared/ui/toast';

// Images and documents (PP1.6-S12, PRJ-04, D-311): up to 10 images and 3 documents of 10 MB each,
// uploaded one after another with progress; order with Move up and Move down; an image as the
// cover; delete after a confirmation. The server checks every file; the checks here only save a
// wasted upload. Thumbnails use 10-minute links.

const p = limits.project;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const DOCUMENT_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
];
const ACCEPT = [...IMAGE_TYPES, ...DOCUMENT_TYPES, '.pdf', '.docx', '.xlsx', '.pptx'].join(',');
const KINDS = ['image', 'document'] as const;
const COVER_SET = 'projects:media.coverSet';
const DELETED = 'projects:media.deleted';
const MAX: Record<ProjectMediaDto['kind'], number> = {
  image: p.imagesMax,
  document: p.documentsMax,
};

function Thumbnail({ projectId, media }: { projectId: string; media: ProjectMediaDto }) {
  const link = useMediaUrl(projectId, media.id);
  if (media.kind === 'document' || !link.data) {
    return (
      <div className="flex size-16 shrink-0 items-center justify-center rounded-md border bg-muted">
        <FileTextIcon className="size-6 text-muted-foreground" aria-hidden />
      </div>
    );
  }
  // Decorative: the file name is next to it.
  return (
    <img src={link.data.url} alt="" className="size-16 shrink-0 rounded-md border object-cover" />
  );
}

export function MediaSection({ project, readOnly }: { project: ProjectDto; readOnly: boolean }) {
  const { t } = useTranslation(['projects', 'profile', 'errors', 'common']);
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ name: string; fraction: number } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ProjectMediaDto | null>(null);
  const [moved, setMoved] = useState('');
  const change = useMediaChange(project.id, (run: () => Promise<unknown>) => run());
  const media = [...project.media].sort((a, b) => a.position - b.position);
  const byKind = (kind: ProjectMediaDto['kind']) => media.filter((m) => m.kind === kind);

  const failed = (error: unknown, name = '') => {
    if (isApiError(error) && error.code === 'FILE_TOO_LARGE')
      return setProblem(t('projects:media.tooLarge'));
    if (isApiError(error) && error.code === 'DOCUMENT_TOO_LARGE_UNPACKED')
      return setProblem(t('projects:media.tooLargeUnpacked', { name }));
    const { key, values } = errorMessage(error);
    setProblem(t(key, values ?? {}));
  };
  const upload = async (files: File[]) => {
    setProblem(null);
    let added = 0;
    const extra = { image: 0, document: 0 };
    for (const file of files) {
      const kind = IMAGE_TYPES.includes(file.type) ? 'image' : 'document';
      if (!IMAGE_TYPES.includes(file.type) && !DOCUMENT_TYPES.includes(file.type)) {
        setProblem(t('projects:media.wrongType', { name: file.name }));
        continue;
      }
      if (file.size > p.fileBytesMax) {
        setProblem(t('projects:media.tooLarge'));
        continue;
      }
      if (byKind(kind).length + extra[kind] >= MAX[kind]) {
        setProblem(t('errors:MEDIA_LIMIT'));
        break;
      }
      setProgress({ name: file.name, fraction: 0 });
      try {
        await change.mutateAsync(() =>
          uploadMedia(project.id, file, (fraction) => setProgress({ name: file.name, fraction })),
        );
        added += 1;
        extra[kind] += 1;
      } catch (error) {
        failed(error, file.name);
        break;
      }
    }
    setProgress(null);
    if (added > 0) showToast((toast) => toast.success(t('projects:media.added', { count: added })));
  };
  const act = async (run: () => Promise<unknown>, done?: string) => {
    setProblem(null);
    try {
      await change.mutateAsync(run);
      if (done) showToast((toast) => toast.success(t(done)));
    } catch (error) {
      failed(error);
    }
  };
  const move = (item: ProjectMediaDto, by: -1 | 1) => {
    const list = byKind(item.kind);
    const from = list.indexOf(item);
    const next = [...list];
    next.splice(from, 1);
    next.splice(from + by, 0, item);
    const order = KINDS.flatMap((kind) => (kind === item.kind ? next : byKind(kind))).map(
      (m) => m.id,
    );
    setMoved(
      t('profile:entry.moved', {
        title: item.filename,
        position: from + by + 1,
        total: list.length,
      }),
    );
    void act(() => orderMedia(project.id, order));
  };
  const busy = progress !== null || change.isPending;

  return (
    <EditSection title={t('projects:media.title')}>
      <p className="text-sm text-muted-foreground">{t('projects:media.hint')}</p>
      {KINDS.map((kind) => {
        const list = byKind(kind);
        return (
          <div key={kind} className="flex flex-col gap-2">
            <h3 className="text-sm font-medium">
              {t(`projects:media.${kind}s`, { used: list.length, max: MAX[kind] })}
            </h3>
            <ul className="flex flex-col gap-2">
              {list.map((item, index) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center gap-3 rounded-md border p-2"
                >
                  <Thumbnail projectId={project.id} media={item} />
                  <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
                    <span className="w-full truncate text-sm">{item.filename}</span>
                    {project.coverMediaId === item.id && <Badge>{t('projects:media.cover')}</Badge>}
                  </div>
                  {!readOnly && (
                    <div className="flex w-full flex-wrap justify-end gap-1 sm:w-auto">
                      {kind === 'image' && project.coverMediaId !== item.id && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => void act(() => setCover(project.id, item.id), COVER_SET)}
                        >
                          {t('projects:media.setCover')}
                        </Button>
                      )}
                      <Button
                        size="icon"
                        variant="ghost"
                        disabled={busy || index === 0}
                        aria-label={t('profile:entry.moveUp', { title: item.filename })}
                        onClick={() => move(item, -1)}
                      >
                        <ArrowUpIcon aria-hidden />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        disabled={busy || index === list.length - 1}
                        aria-label={t('profile:entry.moveDown', { title: item.filename })}
                        onClick={() => move(item, 1)}
                      >
                        <ArrowDownIcon aria-hidden />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        disabled={busy}
                        aria-label={t('profile:entry.delete', { title: item.filename })}
                        onClick={() => setDeleting(item)}
                      >
                        <Trash2Icon aria-hidden />
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      <p role="status" className="sr-only">
        {moved}
      </p>
      {!readOnly && (
        <div>
          <Button type="button" disabled={busy} onClick={() => inputRef.current?.click()}>
            {t('projects:media.add')}
          </Button>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={ACCEPT}
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(event) => {
              void upload([...(event.target.files ?? [])]);
              event.target.value = '';
            }}
          />
        </div>
      )}
      {progress && (
        <div className="flex max-w-sm flex-col gap-1.5">
          <span id="media-progress" className="text-sm">
            {t('projects:media.uploading', {
              name: progress.name,
              percent: Math.round(progress.fraction * 100),
            })}
          </span>
          <progress
            aria-labelledby="media-progress"
            value={progress.fraction}
            max={1}
            className="h-2 w-full accent-primary"
          />
        </div>
      )}
      <div role="alert" className="text-sm text-destructive empty:hidden">
        {problem}
      </div>
      {deleting && (
        <Dialog open onOpenChange={(open) => !open && setDeleting(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('projects:media.deleteTitle')}</DialogTitle>
              <DialogDescription>
                {t('projects:media.deleteText', { name: deleting.filename })}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeleting(null)}>
                {t('common:actions.cancel')}
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  const item = deleting;
                  setDeleting(null);
                  void act(() => deleteMedia(project.id, item.id), DELETED);
                }}
              >
                {t('projects:media.deleteConfirm')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </EditSection>
  );
}
