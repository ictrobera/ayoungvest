import { formatMention, type PostDto } from '@ayoungvest/shared';

import { Example, GallerySection } from './GallerySection';

import { Composer } from '@/features/feed/components/Composer';
import { PostCard } from '@/features/feed/components/PostCard';

// The post composer (PP1.8-S13) and card (S14) in the dev gallery until the home feed page (S08
// of the plan) shows them. Dev and test builds only; posting here uses the real session. The
// sample post is by someone else, so it has no Edit or Delete menu.

const SAMPLE: PostDto = {
  id: '0190a3b4-0000-7000-8000-0000000000aa',
  author: {
    id: '0190a3b4-0000-7000-8000-0000000000bb',
    displayName: 'Hanna Girma',
    avatarUrl: null,
  },
  body: `Our soil sensors worked through the first rains. Thanks ${formatMention('Liya Tesfaye', '0190a3b4-0000-7000-8000-000000000001')} and ${formatMention('አበበ ከበደ', '0190a3b4-0000-7000-8000-000000000002')}.`,
  category: 'progress',
  links: [
    { url: 'https://example.org/field-report', host: 'example.org' },
    { url: 'https://xn--80ak6aa92e.com/', host: 'аррӏе.com' },
  ],
  media: [],
  likeCount: 0,
  commentCount: 0,
  likedByMe: false,
  createdAt: '2026-11-13T08:00:00.000Z',
  editedAt: '2026-11-13T09:00:00.000Z',
  moderation: null,
};

export function PostsSection() {
  return (
    <GallerySection id="posts" title="Posts">
      <Example title="Composer">
        <Composer />
      </Example>
      <Example title="PostCard (Ethiopic mention, look-alike link)">
        <PostCard post={SAMPLE} />
      </Example>
    </GallerySection>
  );
}
