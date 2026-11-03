import { PlusIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ROUTES } from '../routes';

import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';

/**
 * "Post a project" (PM0.3-S05, UI-01): the primary button at the top of the desktop side nav, or a
 * floating action button above the mobile tab bar.
 */
export function PostProjectButton({ variant }: { variant: 'side' | 'fab' }) {
  const { t } = useTranslation();
  const label = t('common:nav.postProject');

  if (variant === 'side') {
    return (
      <Link to={ROUTES.newProject} className={cn(buttonVariants(), 'h-11 w-full')}>
        <PlusIcon />
        <span className="truncate">{label}</span>
      </Link>
    );
  }
  return (
    <Link
      to={ROUTES.newProject}
      aria-label={label}
      title={label}
      className={cn(
        buttonVariants({ size: 'icon' }),
        'fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 size-14 rounded-full shadow-lg md:hidden',
      )}
    >
      <PlusIcon className="size-6" />
    </Link>
  );
}
