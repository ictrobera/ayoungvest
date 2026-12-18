import { AlertTriangleIcon, InfoIcon, XIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/cn';

export type BannerViewProps = {
  text: string;
  /** The text's language, for screen readers and fonts (English when a translation is missing). */
  lang: string;
  level: 'info' | 'warning';
  linkUrl: string | null;
  /** Shown only for info banners that can be dismissed. */
  onDismiss?: (() => void) | undefined;
};

/**
 * The announcement banner as people see it (PP1.13-S05a; D-559, D-576): plain text in its own
 * language, an optional link, a warning look for warnings, and a close button only where it can be
 * dismissed. The banner editor's preview uses it; S05b shows it in every layout.
 */
export function BannerView({ text, lang, level, linkUrl, onDismiss }: BannerViewProps) {
  const { t } = useTranslation('common');
  const warning = level === 'warning';
  const Icon = warning ? AlertTriangleIcon : InfoIcon;
  return (
    <div
      role="region"
      aria-label={t('banner.label')}
      className={cn(
        'flex items-start gap-3 border-b px-4 py-2 text-sm',
        warning ? 'border-warning/60 bg-warning/10' : 'bg-accent text-accent-foreground',
      )}
    >
      <Icon className={cn('mt-0.5 size-4 shrink-0', warning && 'text-warning')} aria-hidden />
      <p className="flex-1" lang={lang}>
        {text}
        {linkUrl && (
          <>
            {' '}
            <a
              href={linkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium underline underline-offset-4"
            >
              {t('banner.link')}
            </a>
          </>
        )}
      </p>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t('banner.dismiss')}
          className="-my-2 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-md hover:bg-background/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <XIcon className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}
