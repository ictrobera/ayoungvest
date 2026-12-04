import type { SitemapEntry, SitemapSources } from './ports.js';

// Sitemaps (PP1.14-S04; plan T21, PRF-06; D-593): built on request, cached an hour by the route,
// and served by the web at /sitemap.xml (the index), /sitemap-profiles.xml and
// /sitemap-projects.xml. The opportunities sitemap is P1.10's (D-430). At most 5,000 URLs each,
// newest first, like the opportunities one; the sitemap protocol allows 50,000.

export const SITEMAP_MAX = 5_000;
const XMLNS = 'http://www.sitemaps.org/schemas/sitemap/0.9';
const SITEMAPS = ['sitemap-profiles.xml', 'sitemap-projects.xml', 'sitemap-opportunities.xml'];

const escapeXml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const document = (root: string, lines: string[]) =>
  [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<${root} xmlns="${XMLNS}">`,
    ...lines,
    `</${root}>`,
    '',
  ].join('\n');

export class SitemapService {
  constructor(private readonly deps: { sources: SitemapSources; appOrigin: string }) {}

  index(): string {
    return document(
      'sitemapindex',
      SITEMAPS.map(
        (name) => `  <sitemap><loc>${escapeXml(`${this.deps.appOrigin}/${name}`)}</loc></sitemap>`,
      ),
    );
  }

  async profiles(): Promise<string> {
    return this.urlset('/u/', await this.deps.sources.profiles(SITEMAP_MAX));
  }

  async projects(): Promise<string> {
    return this.urlset('/projects/', await this.deps.sources.projects(SITEMAP_MAX));
  }

  private urlset(prefix: string, rows: SitemapEntry[]): string {
    return document(
      'urlset',
      rows.map(
        (r) =>
          `  <url><loc>${escapeXml(`${this.deps.appOrigin}${prefix}${r.id}`)}</loc><lastmod>${r.updatedAt.toISOString().slice(0, 10)}</lastmod></url>`,
      ),
    );
  }
}
