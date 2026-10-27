import { Example, GallerySection } from './GallerySection';

import {
  ConnectedNodes,
  SeedToTree,
  SketchToPrototype,
} from '@/features/landing/illustrations/Illustrations';

// The landing illustrations (PM0.4-S51, D-225), for review in both themes. Dev-only gallery.

/** The three landing illustrations at a typical landing size (dev only, PM0.4-S51). */
export function IllustrationsSection() {
  return (
    <GallerySection id="illustrations" title="Illustrations">
      <Example title="Seed to tree, sketch to prototype, connected nodes">
        <div className="grid w-full gap-6 sm:grid-cols-3">
          <SeedToTree className="h-auto w-full" />
          <SketchToPrototype className="h-auto w-full" />
          <ConnectedNodes className="h-auto w-full" />
        </div>
      </Example>
    </GallerySection>
  );
}
