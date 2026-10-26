import { Example, GallerySection } from './GallerySection';

import { BottomTabBar } from '@/app/nav/BottomTabBar';
import { SideNav } from '@/app/nav/SideNav';
import { TopBar } from '@/app/nav/TopBar';

// The navigation pieces (PM0.3-S05) in frames. They switch with CSS at 768 px, so the side nav
// shows on wide screens and the tab bar (with More) on narrow ones: resize the window to see both.
// `transform` makes each frame the containing block for the fixed tab bar. Dev-only (PM0.3-S11).

/** TopBar, SideNav and BottomTabBar/MoreSheet in frames (dev only, PM0.3-S11). */
export function NavigationSection() {
  return (
    <GallerySection id="navigation" title="Navigation">
      <Example title="TopBar">
        <div className="w-full overflow-hidden rounded-md border">
          <TopBar />
        </div>
      </Example>
      <Example title="SideNav (768 px and wider)">
        <div className="h-96 w-full overflow-hidden rounded-md border [transform:translateZ(0)]">
          <SideNav />
        </div>
      </Example>
      <Example title="BottomTabBar and More sheet (narrower than 768 px)">
        <div className="relative h-24 w-full max-w-[360px] overflow-hidden rounded-md border [transform:translateZ(0)]">
          <BottomTabBar />
        </div>
      </Example>
    </GallerySection>
  );
}
