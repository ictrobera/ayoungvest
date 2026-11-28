import { LockIcon } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation, useParams } from 'react-router';

import { AboutSection, ProfileSection } from '../components/AboutSection';
import { CopyProfileLink } from '../components/CopyProfileLink';
import { EntryLists } from '../components/EntryList';
import { ProfileHeader } from '../components/ProfileHeader';
import { useProfile } from '../hooks';
import { profilePath, resolveProfileParam } from '../resolve-param';

import { ROUTES } from '@/app/routes';
import { signInPath } from '@/features/auth/next-path';
import { useSession } from '@/features/auth/useSession';
import { NetworkSummary } from '@/features/network/components/NetworkSummary';
import { ProfileNetworkActions } from '@/features/network/components/ProfileNetworkActions';
import { ActivityTab } from '@/features/profile/components/ActivityTab';
import { ProfileProjects } from '@/features/projects/team/ProfileProjects';
import { ModerationNotice } from '@/features/reports/components/ModerationNotice';
import { isApiError } from '@/shared/api/api-error';
import { NotFoundPage } from '@/shared/components/NotFoundPage';
import { PageMeta } from '@/shared/components/PageMeta';
import type { SkeletonVariant } from '@/shared/components/states/LoadingSkeleton';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { buttonVariants } from '@/shared/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';

// A profile at /u/:param (PP1.3-S11, PRF-01/02/06, D-g, D-264). Visitors who open a members-only
// or unknown profile get the same sign-in prompt, with no profile data; members get "Page not
// found". Only a profile a visitor can see may be indexed: everything else is `noindex` (the edge
// middleware sends the header for crawlers, S07). Owners get "Edit profile" (S13, D-269).

const DETAIL: SkeletonVariant = 'detail';
const TAB = { profile: 'profile', activity: 'activity' } as const;

/** Adds `<meta name="robots" content="noindex">` while mounted. */
function useNoIndex(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const tag = document.createElement('meta');
    tag.name = 'robots';
    tag.content = 'noindex';
    document.head.append(tag);
    return () => tag.remove();
  }, [active]);
}

function SignInPrompt() {
  const { t } = useTranslation(['profile', 'auth']);
  const { pathname } = useLocation();
  return (
    <section className="mx-auto flex max-w-md flex-col items-center gap-2 px-4 py-12 text-center">
      <PageMeta title={t('profile:page.signInTitle')} />
      <LockIcon aria-hidden className="mb-2 size-10 text-muted-foreground" />
      <h1 className="text-xl font-semibold">{t('profile:page.signInTitle')}</h1>
      <p className="text-sm text-muted-foreground">{t('profile:page.signInText')}</p>
      <Link to={signInPath(pathname)} className={buttonVariants({ className: 'mt-4' })}>
        {t('auth:signIn.submit')}
      </Link>
    </section>
  );
}

export function ProfilePage() {
  const { t } = useTranslation(['profile', 'common']);
  const { param } = useParams();
  const userId = resolveProfileParam(param);
  const session = useSession();
  const viewer = session.data?.user ?? null;
  const profile = useProfile(userId ?? '');
  const hidden = userId === null || (isApiError(profile.error) && profile.error.status === 404);
  // Indexable only when a visitor (like a crawler) can see it, which means it is public.
  useNoIndex(session.isPending || viewer !== null || hidden);

  if (session.isPending) return null;
  if (hidden) return viewer ? <NotFoundPage /> : <SignInPrompt />;
  const own = viewer?.id === userId;

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6 py-6">
      <QueryBoundary query={profile} skeleton={DETAIL}>
        {(data) => (
          <>
            <PageMeta title={data.displayName} />
            {own && data.moderation && <ModerationNotice notice={data.moderation} />}
            <ProfileHeader
              profile={data}
              details={<NetworkSummary userId={data.userId} own={own} />}
              actions={
                own ? (
                  <>
                    <Link to={ROUTES.editProfile} className={buttonVariants()}>
                      {t('profile:edit.title')}
                    </Link>
                    <CopyProfileLink userId={data.userId} />
                  </>
                ) : (
                  // Connect and Follow for everyone else (PP1.5-S05).
                  <ProfileNetworkActions userId={data.userId} name={data.displayName} />
                )
              }
            />
            <Tabs defaultValue={TAB.profile}>
              <TabsList>
                <TabsTrigger value={TAB.profile}>{t('profile:page.tabProfile')}</TabsTrigger>
                <TabsTrigger value={TAB.activity}>{t('profile:page.tabActivity')}</TabsTrigger>
              </TabsList>
              <TabsContent value={TAB.profile} className="mt-4 flex flex-col gap-8">
                <AboutSection profile={data} />
                <EntryLists profile={data} />
                {/* PRF-03 (PP1.7-S11): the projects this member created or joined. */}
                <ProfileSection title={t('profile:page.projects')}>
                  <ProfileProjects userId={data.userId} own={own} />
                </ProfileSection>
              </TabsContent>
              <TabsContent value={TAB.activity} className="mt-4">
                {/* PRF-05 (PP1.8-S21). */}
                <ActivityTab userId={data.userId} own={own} />
              </TabsContent>
            </Tabs>
          </>
        )}
      </QueryBoundary>
    </section>
  );
}

/** /profile → your own profile (signed in; RequireAuth handles visitors). */
export function MyProfileRedirect() {
  const { data } = useSession();
  return data?.user ? <Navigate to={profilePath(data.user.id)} replace /> : null;
}
