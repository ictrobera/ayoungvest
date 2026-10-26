import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

// Page title and description (PM0.3-S06): "Page name — AyoungVest", and the approved default
// description (D-199) unless a page passes its own. The title is set on `document.title` because
// index.html keeps a static <title> for the moment before JavaScript runs; the description uses
// React 19 document metadata.
export function PageMeta({ title, description }: { title?: string; description?: string }) {
  const { t } = useTranslation();
  const app = t('common:appName');
  const fullTitle = title && title !== app ? t('common:meta.title', { page: title, app }) : app;
  useEffect(() => {
    document.title = fullTitle;
  }, [fullTitle]);
  return <meta name="description" content={description ?? t('common:meta.description')} />;
}
