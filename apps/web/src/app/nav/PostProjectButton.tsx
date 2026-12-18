import { PlusIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, matchPath, useLocation } from 'react-router';

import { ROUTES } from '../routes';

import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';

/**
 * Pages without the floating button (UX-F2, USE-01, D-642): on a phone it covered Continue in
 * onboarding and the end of a select in the project form (usability pre-check P-3, D-640), and on
 * the project form and editor it only leads back to a new form. The side nav keeps its button.
 */
const NO_FAB = [ROUTES.onboarding, ROUTES.newProject, ROUTES.editProject];

/**
 * "Post a project" (PM0.3-S05, UI-01): the primary button at the top of the desktop side nav, or a
 * floating action button above the mobile tab bar.
 */
export function PostProjectButton({ variant }: { variant: 'side' | 'fab' }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const label = t('common:nav.postProject');

  if (variant === 'side') {
    return (
      <Link to={ROUTES.newProject} className={cn(buttonVariants(), 'w-full')}>
        <PlusIcon />
        <span className="truncate">{label}</span>
      </Link>
    );
  }
  if (NO_FAB.some((pattern) => matchPath(pattern, pathname))) return null;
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
