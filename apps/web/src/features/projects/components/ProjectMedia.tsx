import type { ProjectMediaDto } from '@ayoungvest/shared';
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useMediaUrl } from '../hooks';

import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/shared/ui/dialog';

// Project images and documents on the project page (PP1.6-S15, PRJ-04, PRJ-06): every file comes
// through a 10-minute link the server gives after its own check, fetched again if it has expired.
// Images open larger in a dialog with Previous and Next; documents download (never open inline).

/** One image through its link; asks for a new link if the old one has expired. */
export function ProjectImage(props: {
  projectId: string;
  mediaId: string;
  alt: string;
  width?: number | null;
  height?: number | null;
  className?: string;
  eager?: boolean;
}) {
  const link = useMediaUrl(props.projectId, props.mediaId);
  if (!link.data) return <div className={`bg-muted ${props.className ?? ''}`} />;
  return (
    <img
      src={link.data.url}
      alt={props.alt}
      width={props.width ?? undefined}
      height={props.height ?? undefined}
      loading={props.eager ? 'eager' : 'lazy'}
      onError={() => void link.refetch()}
      className={props.className}
    />
  );
}

export function MediaGallery({
  projectId,
  images,
}: {
  projectId: string;
  images: ProjectMediaDto[];
}) {
  const { t } = useTranslation(['projects', 'common']);
  const [open, setOpen] = useState<number | null>(null);
  if (images.length === 0) return null;
  const shown = open === null ? null : images[open]!;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{t('projects:page.images')}</h2>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {images.map((image, index) => (
          <li key={image.id}>
            <button
              type="button"
              className="block w-full overflow-hidden rounded-md border focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              aria-label={t('projects:page.openImage', { name: image.filename })}
              onClick={() => setOpen(index)}
            >
              <ProjectImage
                projectId={projectId}
                mediaId={image.id}
                alt={image.filename}
                width={image.width}
                height={image.height}
                className="aspect-[4/3] w-full object-cover"
              />
            </button>
          </li>
        ))}
      </ul>
      {shown && open !== null && (
        <Dialog open onOpenChange={(next) => !next && setOpen(null)}>
          <DialogContent className="sm:max-w-3xl" aria-describedby={undefined}>
            <DialogTitle className="truncate pe-8">
              {t('projects:page.imageOf', { number: open + 1, total: images.length })}
            </DialogTitle>
            <ProjectImage
              projectId={projectId}
              mediaId={shown.id}
              alt={shown.filename}
              width={shown.width}
              height={shown.height}
              eager
              className="max-h-[70vh] w-full rounded-md object-contain"
            />
            {images.length > 1 && (
              <div className="flex justify-between">
                <Button
                  variant="outline"
                  onClick={() => setOpen((open - 1 + images.length) % images.length)}
                >
                  <ChevronLeftIcon aria-hidden />
                  {t('projects:page.previous')}
                </Button>
                <Button variant="outline" onClick={() => setOpen((open + 1) % images.length)}>
                  {t('projects:page.next')}
                  <ChevronRightIcon aria-hidden />
                </Button>
              </div>
            )}
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}

function DocumentLink({ projectId, media }: { projectId: string; media: ProjectMediaDto }) {
  const { t } = useTranslation(['projects']);
  const link = useMediaUrl(projectId, media.id);
  return (
    <a
      href={link.data?.url}
      aria-disabled={!link.data}
      className="inline-flex items-center gap-2 text-sm font-medium text-primary underline"
      aria-label={t('projects:page.download', { name: media.filename })}
    >
      <DownloadIcon className="size-4" aria-hidden />
      {media.filename}
    </a>
  );
}

export function DocumentList({
  projectId,
  documents,
}: {
  projectId: string;
  documents: ProjectMediaDto[];
}) {
  const { t } = useTranslation(['projects']);
  if (documents.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{t('projects:page.documents')}</h2>
      <ul className="flex flex-col gap-2">
        {documents.map((document) => (
          <li key={document.id}>
            <DocumentLink projectId={projectId} media={document} />
          </li>
        ))}
      </ul>
    </section>
  );
}
