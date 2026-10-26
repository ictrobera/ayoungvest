import type { ReactNode } from 'react';
import { Outlet } from 'react-router';

import { BottomTabBar } from '../nav/BottomTabBar';
import { PostProjectButton } from '../nav/PostProjectButton';
import { SideNav } from '../nav/SideNav';
import { TopBar } from '../nav/TopBar';
import { OfflineNotice } from '../pwa/OfflineNotice';

import { SkipLink } from './SkipLink';

// Member frame (PM0.3-S05, UI-01/UI-02). Tab order: skip link → top bar → navigation → main. Below
// 768 px the tab bar and the FAB are fixed at the bottom, and main is padded so they never cover it.
// Renders `children` when given (a guard's fallback page), otherwise the route's page.
export function AppLayout({ children }: { children?: ReactNode }) {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <SkipLink />
      <TopBar />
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
        </main>
      </div>
    </div>
  );
}
