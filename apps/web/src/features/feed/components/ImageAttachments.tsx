import { limits } from '@ayoungvest/shared/limits';
import { ImagePlusIcon, XIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { uploadPostImage } from '../api';

import { errorMessage } from '@/shared/api/error-messages';
import { Button } from '@/shared/ui/button';

// Images for a post or an update being written (PP1.8-S13; shared with updates in S20): up to 4
// JPEG, PNG or WebP images under 10 MB, uploaded at once with progress; each can be removed and
// each failure is explained. They are attached when the post or update is published.

const c = limits.content;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
type Image = { key: string; name: string; mediaId?: string; previewUrl?: string; fraction: number };

export function useImageUploads() {
  const { t } = useTranslation(['feed', 'profile', 'errors']);
  const [images, setImages] = useState<Image[]>([]);
  const [problem, setProblem] = useState<string | null>(null);

  const add = async (files: File[]) => {
    setProblem(null);
    let slots = c.imagesPerItem - images.length;
    for (const file of files) {
      if (!IMAGE_TYPES.includes(file.type)) {
        setProblem(t('feed:composer.imageType', { name: file.name }));
        continue;
      }
      if (file.size > c.imageBytesMax) {
        setProblem(t('feed:composer.imageTooLarge', { name: file.name }));
        continue;
      }
      if (slots <= 0) {
        setProblem(t('profile:edit.errors.limit', { count: c.imagesPerItem }));
        break;
      }
      slots -= 1;
      const key = crypto.randomUUID();
      setImages((list) => [...list, { key, name: file.name, fraction: 0 }]);
      const update = (change: Partial<Image>) =>
        setImages((list) => list.map((i) => (i.key === key ? { ...i, ...change } : i)));
      try {
        const done = await uploadPostImage(file, (fraction) => update({ fraction }));
        update({ ...done, fraction: 1 });
      } catch (error) {
        setImages((list) => list.filter((i) => i.key !== key));
        const { key: reason, values } = errorMessage(error);
        setProblem(
          t('feed:composer.imageFailed', { name: file.name, reason: t(reason, values ?? {}) }),
        );
      }
    }
  };

  return {
    images,
    problem,
    add,
    remove: (key: string) => setImages((list) => list.filter((i) => i.key !== key)),
    clear: () => setImages([]),
    uploading: images.some((i) => !i.mediaId),
    mediaIds: images.flatMap((i) => (i.mediaId ? [i.mediaId] : [])),
  };
}

type Uploads = ReturnType<typeof useImageUploads>;

/** The chosen images with progress and Remove, then any problem. */
export function ImageList({ uploads }: { uploads: Uploads }) {
  const { t } = useTranslation(['feed']);
  return (
    <>
      {uploads.images.length > 0 && (
        <ul
          className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          aria-label={t('feed:composer.images')}
        >
          {uploads.images.map((image) => (
            <li key={image.key} className="relative overflow-hidden rounded-md border">
              {image.previewUrl ? (
                <img src={image.previewUrl} alt="" className="aspect-square w-full object-cover" />
              ) : (
                <div className="flex aspect-square items-center justify-center p-2">
                  <progress
                    value={image.fraction}
                    max={1}
                    aria-label={t('feed:composer.uploading', { name: image.name })}
                    className="w-full"
                  />
                </div>
              )}
              {image.mediaId && (
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  className="absolute top-1 right-1"
                  aria-label={t('feed:composer.removeImage', { name: image.name })}
                  onClick={() => uploads.remove(image.key)}
                >
                  <XIcon aria-hidden />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div role="alert" className="text-sm text-destructive empty:hidden">
        {uploads.problem}
      </div>
    </>
  );
}

/** "Add image" (approved, action-labels §7) and its hidden file picker. */
export function AddImageButton({ uploads }: { uploads: Uploads }) {
  const { t } = useTranslation(['feed']);
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept={IMAGE_TYPES.join(',')}
        multiple
        hidden
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = '';
          void uploads.add(files);
        }}
      />
      <Button
        type="button"
        variant="outline"
        disabled={uploads.images.length >= c.imagesPerItem}
        onClick={() => fileRef.current?.click()}
      >
        <ImagePlusIcon aria-hidden />
        {t('feed:addImage')}
      </Button>
    </>
  );
}
