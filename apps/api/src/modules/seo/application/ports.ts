// What the sitemaps need from other modules (PP1.14-S04, D-593); wired in seo/index.ts.

export type SitemapEntry = { id: string; updatedAt: Date };

export interface SitemapSources {
  /** Public profiles a visitor could open, processing-restricted accounts left out. */
  profiles(limit: number): Promise<SitemapEntry[]>;
  /** Published public-summary projects. */
  projects(limit: number): Promise<SitemapEntry[]>;
}
