import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { AboutEditor } from '../edit/AboutEditor';
import { BasicsSection } from '../edit/BasicsSection';
import { ENTRY_TYPE_LIST } from '../edit/entry-fields';
import { EntryEditor } from '../edit/EntryEditor';
import { PhotoSection } from '../edit/PhotoSection';
import { VisibilityEditor } from '../edit/VisibilityEditor';
import { useMyProfile } from '../hooks';
import { profilePath } from '../resolve-param';

import { PageMeta } from '@/shared/components/PageMeta';
import type { SkeletonVariant } from '@/shared/components/states/LoadingSkeleton';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { buttonVariants } from '@/shared/ui/button';

// /profile/edit (PP1.3-S13–S15, PRF-01, PRF-02, PRF-06, PRF-07, ACC-07, D-269): the photo,
// Basics, About, the entry lists and Visibility, each saved on its own.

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
            <PhotoSection profile={data} />
            <BasicsSection profile={data} />
            <AboutEditor profile={data} />
            {ENTRY_TYPE_LIST.map((type) => (
              <EntryEditor key={type} type={type} profile={data} />
            ))}
            <VisibilityEditor profile={data} />
          </>
        )}
      </QueryBoundary>
    </section>
  );
}
