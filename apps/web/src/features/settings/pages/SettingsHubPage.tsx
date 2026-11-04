import { ChevronRightIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { SETTINGS_SECTIONS } from '../sections';

import { PageMeta } from '@/shared/components/PageMeta';

// The settings hub (PP1.1-S13, D-247): one link per built section.

export function SettingsHubPage() {
  const { t } = useTranslation();
  return (
    <section className="mx-auto w-full max-w-2xl py-6">
      <PageMeta title={t('common:nav.settings')} />
      <h1 className="text-2xl font-semibold tracking-tight">{t('common:nav.settings')}</h1>
      <ul className="mt-6 flex flex-col divide-y rounded-md border">
        {SETTINGS_SECTIONS.map(({ id, labelKey, descriptionKey, path }) => (
          <li key={id}>
            <Link
              to={path}
              className="flex min-h-11 items-center justify-between gap-3 px-4 py-3 hover:bg-accent"
            >
              <span className="flex flex-col">
                <span className="font-medium">{t(labelKey)}</span>
                <span className="text-sm text-muted-foreground">{t(descriptionKey)}</span>
              </span>
              <ChevronRightIcon className="size-5 shrink-0" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
