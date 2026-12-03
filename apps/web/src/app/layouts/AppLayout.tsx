import type { ReactNode } from 'react';
import { Outlet } from 'react-router';

import { BottomTabBar } from '../nav/BottomTabBar';
import { PostProjectButton } from '../nav/PostProjectButton';
import { SideNav } from '../nav/SideNav';
import { TopBar } from '../nav/TopBar';
import { OfflineNotice } from '../pwa/OfflineNotice';

import { SkipLink } from './SkipLink';

import { SiteBanner } from '@/features/banner/SiteBanner';
import { DesignationNotice } from '@/shared/components/DesignationNotice';

// Member frame (PM0.3-S05, UI-01/UI-02). Tab order: skip link → top bar → navigation → main. Below
// 768 px the tab bar and the FAB are fixed at the bottom, and main is padded so they never cover it.
// The announcement banner sits under the top bar (PP1.13-S05b). Renders `children` when given (a
// guard's fallback page), otherwise the route's page. The designation notice closes every page
// (LEG-03, PP1.14-S04).
export function AppLayout({ children }: { children?: ReactNode }) {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <SkipLink />
      <TopBar />
      <SiteBanner />
      <OfflineNotice />
      <BottomTabBar />
      <PostProjectButton variant="fab" />
      <div className="flex">
        <SideNav />
        <main
          id="main"
          tabIndex={-1}
          className="min-w-0 flex-1 px-4 pt-6 pb-[calc(9rem+env(safe-area-inset-bottom))] focus:outline-none md:pb-6"
        >
          {children ?? <Outlet />}
          <footer className="mx-auto mt-12 max-w-3xl border-t pt-4">
            <DesignationNotice variant="site" className="text-xs" />
          </footer>
        </main>
      </div>
    </div>
  );
}
