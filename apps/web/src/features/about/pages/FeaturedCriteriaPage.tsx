import { useTranslation } from 'react-i18next';

import { PageMeta } from '@/shared/components/PageMeta';

// /about/featured (PP1.8-S18, PRJ-14; D-355): how the AyoungVest team chooses featured projects.
// Open to everyone. The last paragraph is the required statement that being featured is not an
// endorsement, verification or investment recommendation. Each paragraph is one key (whole
// sentences for translation).

const PARAGRAPHS = ['what', 'how', 'rotation', 'notEndorsement'] as const;

export function FeaturedCriteriaPage() {
  const { t } = useTranslation(['feed']);
  return (
    <article className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-8">
      <PageMeta title={t('feed:about.featured.title')} />
      <h1 className="text-2xl font-semibold tracking-tight">{t('feed:about.featured.title')}</h1>
      {PARAGRAPHS.map((key) => (
        <p key={key} className={key === 'notEndorsement' ? 'font-medium' : undefined}>
          {t(`feed:about.featured.${key}`)}
        </p>
      ))}
    </article>
  );
}
