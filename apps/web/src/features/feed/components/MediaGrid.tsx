import type { ContentMediaDto } from '@ayoungvest/shared';
import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/cn';

// The images of a post or an update (PP1.8-S14, PERF-01): one wide, or a grid of two columns.
// Width and height reserve the space (no layout jump); images load as they scroll in. Their
// addresses are signed links from the server.

export function MediaGrid({ media }: { media: ContentMediaDto[] }) {
  const { t } = useTranslation(['feed']);
  if (media.length === 0) return null;
  return (
    <ul className={cn('grid gap-2', media.length > 1 && 'grid-cols-2')}>
      {media.map((image, index) => (
        <li key={image.id} className="overflow-hidden rounded-md border bg-muted">
          <img
            src={image.url}
            width={image.width}
            height={image.height}
            loading="lazy"
            decoding="async"
            alt={t('feed:post.image', { number: index + 1, total: media.length })}
            className={cn(
              'h-auto w-full object-cover',
              media.length > 1 ? 'aspect-square' : 'max-h-[32rem]',
            )}
          />
        </li>
      ))}
    </ul>
  );
}
