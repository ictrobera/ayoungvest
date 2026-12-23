import type { OpportunityMetaDto, ProfileMeta, ProjectMetaDto } from '@ayoungvest/shared';

// Link previews for the site's own pages (PP1.14-Y5, D-666): the web app's index.html with the
// page's tags, or the generic tags and `noindex` (indexing fails closed). The same tags as the
// Cloudflare Pages edge (`apps/web/edge/edge.ts`, D-416, D-422), which goes in Y7.

export type PreviewKind = 'u' | 'projects' | 'opportunities';
export const PREVIEW_KINDS: readonly PreviewKind[] = ['u', 'projects', 'opportunities'];

/** The tags to inject; `index: false` keeps the preview but adds `noindex` (PP1.10-S05b). */
export type Tags = { block: string; index: boolean } | null;

const BLOCK = /<!--av:meta:start-->[\s\S]*?<!--av:meta:end-->/;

/** HTML-escapes text for an attribute or element (every injected value goes through this). */
export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const lines = (tags: string[]) => tags.join('\n    ');

/** A public profile; without a headline, index.html's own description (already escaped). */
export function profileTags(meta: ProfileMeta, pageUrl: string, fallback: string): Tags {
  if (!meta.indexable) return null;
  const title = escapeHtml(`${meta.name} — AyoungVest`);
  const description = meta.headline === null ? fallback : escapeHtml(meta.headline);
  return {
    index: true,
    block: lines([
      `<title>${title}</title>`,
      `<meta name="description" content="${description}" />`,
      `<meta property="og:type" content="profile" />`,
      `<meta property="og:title" content="${title}" />`,
      `<meta property="og:description" content="${description}" />`,
      `<meta property="og:url" content="${escapeHtml(pageUrl)}" />`,
      ...(meta.avatarUrl
        ? [`<meta property="og:image" content="${escapeHtml(meta.avatarUrl)}" />`]
        : []),
      `<meta name="twitter:card" content="summary" />`,
    ]),
  };
}

/** A published Public summary project (PP1.6-S08): title, summary, sector, stage, image. */
export function projectTags(meta: ProjectMetaDto, pageUrl: string): Tags {
  if (!meta.indexable || !meta.title || !meta.imageUrl) return null;
  const title = escapeHtml(`${meta.title} — AyoungVest`);
  const description = escapeHtml(
    `${meta.summary ?? ''} (${meta.primarySector ?? ''}, ${meta.stage ?? ''})`,
  );
  return {
    index: true,
    block: lines([
      `<title>${title}</title>`,
      `<meta name="description" content="${description}" />`,
      `<meta property="og:type" content="website" />`,
      `<meta property="og:title" content="${title}" />`,
      `<meta property="og:description" content="${description}" />`,
      `<meta property="og:url" content="${escapeHtml(pageUrl)}" />`,
      `<meta property="og:image" content="${escapeHtml(meta.imageUrl)}" />`,
      `<meta name="twitter:card" content="summary_large_image" />`,
    ]),
  };
}

/** A listing (PP1.10-S05b): open verified ones indexable, open unverified ones `noindex`. */
export function opportunityTags(meta: OpportunityMetaDto, pageUrl: string): Tags {
  if (meta.preview === 'none') return null;
  const title = escapeHtml(`${meta.title} — AyoungVest`);
  const facts = [meta.organizationName, meta.type, meta.deadline, meta.verification];
  const description = escapeHtml([facts.join(' · '), meta.description].filter(Boolean).join(' '));
  return {
    index: meta.preview === 'indexable',
    block: lines([
      `<title>${title}</title>`,
      `<meta name="description" content="${description}" />`,
      `<link rel="canonical" href="${escapeHtml(pageUrl)}" />`,
      `<meta property="og:type" content="website" />`,
      `<meta property="og:title" content="${title}" />`,
      `<meta property="og:description" content="${description}" />`,
      `<meta property="og:url" content="${escapeHtml(pageUrl)}" />`,
      `<meta property="og:image" content="${escapeHtml(meta.imageUrl)}" />`,
      `<meta name="twitter:card" content="summary_large_image" />`,
    ]),
  };
}

/** index.html's default description, for a profile without a headline. */
export const defaultDescription = (html: string) =>
  /<meta\s+name="description"\s+content="([^"]*)"/.exec(html)?.[1] ?? '';

/** The page with its tags put in, and whether it may be indexed. */
export function tagPage(html: string, tags: Tags): { html: string; index: boolean } {
  return tags
    ? // A function, not a string: in a replacement string `$&`, `$'` and `` $` `` splice in the page
      // itself, and members' text holds `$` (escaped `$"` is `$&quot;`; R1c-F1, D-688).
      { html: html.replace(BLOCK, () => tags.block), index: tags.index }
    : { html, index: false };
}

// Paths crawlers are asked to skip (PP1.14-S04, D-593): guidance only; the API protects them.
const ROBOTS_DISALLOW = [
  '/admin',
  '/settings',
  '/api/',
  '/onboarding',
  '/notifications',
  '/invitations',
  '/profile/edit',
  '/projects/new',
  '/projects/mine',
  '/projects/*/edit',
  '/projects/*/team',
  '/opportunities/saved',
  '/account/',
  '/reset-password',
  '/verify-email',
  '/appeal',
];

/** `robots.txt` with the sitemap on the site's own origin. */
export function robotsTxt(appOrigin: string): string {
  return [
    'User-agent: *',
    ...ROBOTS_DISALLOW.map((path) => `Disallow: ${path}`),
    '',
    `Sitemap: ${appOrigin}/sitemap.xml`,
    '',
  ].join('\n');
}
