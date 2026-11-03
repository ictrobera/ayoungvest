import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Page title and description (PM0.3-S06): "Page name — AyoungVest", and the approved default
 * description (D-199) unless a page passes its own. Both update the tags index.html already has
 * (S10, D-207: the static description serves link previews and crawlers without JavaScript), so
 * there is never a second description tag.
 */
export function PageMeta({ title, description }: { title?: string; description?: string }) {
  const { t } = useTranslation();
  const app = t('common:appName');
  const fullTitle = title && title !== app ? t('common:meta.title', { page: title, app }) : app;
  const content = description ?? t('common:meta.description');
  useEffect(() => {
    document.title = fullTitle;
  }, [fullTitle]);
  useEffect(() => {
    let tag = document.head.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!tag) {
      tag = document.createElement('meta');
      tag.name = 'description';
      document.head.append(tag);
    }
    tag.content = content;
  }, [content]);
  return null;
}
