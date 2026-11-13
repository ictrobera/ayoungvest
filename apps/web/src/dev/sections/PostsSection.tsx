import { Example, GallerySection } from './GallerySection';

import { Composer } from '@/features/feed/components/Composer';

// The post composer (PP1.8-S13) in the dev gallery until the home feed page (S08 of the plan)
// shows it. Dev and test builds only; posting here uses the signed-in member's real session.
export function PostsSection() {
  return (
    <GallerySection id="posts" title="Posts">
      <Example title="Composer">
        <Composer />
      </Example>
    </GallerySection>
  );
}
