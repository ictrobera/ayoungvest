import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { AboutEditor } from '../edit/AboutEditor';
import { BasicsSection } from '../edit/BasicsSection';
import { VisibilityEditor } from '../edit/VisibilityEditor';
import { useMyProfile } from '../hooks';
import { profilePath } from '../resolve-param';

import { PageMeta } from '@/shared/components/PageMeta';
import type { SkeletonVariant } from '@/shared/components/states/LoadingSkeleton';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { buttonVariants } from '@/shared/ui/button';

// /profile/edit (PP1.3-S13, PRF-01, PRF-06, ACC-07, D-269): Basics, About and Visibility, each
// saved on its own. The entry editors come in S14, the photo in S15.

const DETAIL: SkeletonVariant = 'detail';

export function EditProfilePage() {
  const { t } = useTranslation(['profile']);
  const profile = useMyProfile();
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6 py-6">
      <PageMeta title={t('profile:edit.title')} />
      <QueryBoundary query={profile} skeleton={DETAIL}>
        {(data) => (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-2xl font-semibold tracking-tight">{t('profile:edit.title')}</h1>
              <Link
                to={profilePath(data.userId)}
                className={buttonVariants({ variant: 'outline' })}
              >
                {t('profile:edit.view')}
              </Link>
            </div>
            <BasicsSection profile={data} />
            <AboutEditor profile={data} />
            <VisibilityEditor profile={data} />
          </>
        )}
      </QueryBoundary>
    </section>
  );
}
