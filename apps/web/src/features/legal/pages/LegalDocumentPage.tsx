import {
  isDraftLegalVersion,
  publishedLegalDocuments,
  type PublishedLegalDocument,
} from '@ayoungvest/shared';
import { useTranslation } from 'react-i18next';
import Markdown from 'react-markdown';
import { useParams } from 'react-router';

import { NotFoundPage } from '@/shared/components/NotFoundPage';
import { PageMeta } from '@/shared/components/PageMeta';
import { useFormat } from '@/shared/lib/useFormat';

// Legal pages (PP1.1-S01, LEG-04): /legal/<slug> shows the current version, /legal/<slug>/<version>
// a specific one. Text is Markdown, rendered without raw HTML (D-228). Version 0 is the placeholder
// draft: dev and test builds show it with a banner; production shows "Page not found" until v1
// exists (D-229). The version list is shared with the API seed (`publishedLegalDocuments`).

const SHOW_DRAFTS = import.meta.env.MODE !== 'production';

// Production builds don't even contain the v0 drafts: only versions 1 and up are bundled there.
const files: Record<string, string> = SHOW_DRAFTS
  ? import.meta.glob<string>('../../../content/legal/*/*.md', {
      query: '?raw',
      import: 'default',
      eager: true,
    })
  : import.meta.glob<string>('../../../content/legal/*/[1-9]*.md', {
      query: '?raw',
      import: 'default',
      eager: true,
    });

function visible(doc: PublishedLegalDocument): boolean {
  return SHOW_DRAFTS || !isDraftLegalVersion(doc.version);
}

/** A YYYY-MM-DD calendar date as local midnight, so it shows the same day in every timezone. */
export function calendarDate(isoDay: string): Date {
  const [year, month, day] = isoDay.split('-').map(Number) as [number, number, number];
  return new Date(year, month - 1, day);
}

/** The document for a URL: a specific version, or the latest visible one. */
export function findLegalDocument(
  slug: string | undefined,
  version: string | undefined,
  locale = 'en',
): { doc: PublishedLegalDocument; markdown: string } | null {
  const candidates = publishedLegalDocuments.filter(
    (doc) => doc.slug === slug && doc.locale === locale && visible(doc),
  );
  const doc = version
    ? candidates.find((d) => d.version === version)
    : [...candidates].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0];
  if (!doc) return null;
  const markdown = files[`../../../content/legal/${doc.slug}/${doc.version}.${doc.locale}.md`];
  return markdown === undefined ? null : { doc, markdown };
}

/** A legal document page (visitors and members). */
export function LegalDocumentPage() {
  const { t } = useTranslation(['legal', 'common']); // loads the legal namespace
  const { formatDate } = useFormat();
  const { doc: slug, version } = useParams();
  const found = findLegalDocument(slug, version);
  if (!found) return <NotFoundPage />;
  const { doc, markdown } = found;
  const title = t(`legal:title.${doc.slug}`);
  return (
    <article className="mx-auto max-w-3xl py-6">
      <PageMeta title={title} />
      {isDraftLegalVersion(doc.version) && (
        <p className="mb-6 rounded-md border border-warning px-4 py-3 text-sm font-medium text-warning">
          {t('legal:draftBanner')}
        </p>
      )}
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {t('legal:version', { version: doc.version })} ·{' '}
        {t('legal:published', {
          date: formatDate(calendarDate(doc.publishedAt), 'long'),
        })}
      </p>
      <div className="mt-8 space-y-4 leading-relaxed [&_a]:text-primary [&_a]:underline [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:mt-6 [&_h3]:font-semibold [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6">
        <Markdown>{markdown}</Markdown>
      </div>
    </article>
  );
}
