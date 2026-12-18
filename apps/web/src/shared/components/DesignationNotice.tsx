import { useTranslation } from 'react-i18next';

import { STARTUPET_URL } from '@/shared/config/links';
import { cn } from '@/shared/lib/cn';

const KEYS = {
  site: ['common:designation.notice', 'common:designation.source'],
  project: ['common:designation.projectNote', 'common:designation.projectSource'],
} as const;

/**
 * LEG-03 (PP1.14-S04, D-593): AyoungVest doesn't grant startup designation. Shown in the public
 * footer, at the bottom of the signed-in layout and in the project editor. The second sentence
 * links to StartupET once its official address is known (Q-29).
 */
export function DesignationNotice({
  variant,
  url = STARTUPET_URL,
  className,
}: {
  variant: keyof typeof KEYS;
  url?: string | null;
  className?: string;
}) {
  const { t } = useTranslation(['common']);
  const [notice, source] = KEYS[variant];
  return (
    <p className={cn('text-sm text-muted-foreground', className)}>
      {t(notice)}{' '}
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline underline-offset-4"
        >
          {t(source)}
        </a>
      ) : (
        t(source)
      )}
    </p>
  );
}
