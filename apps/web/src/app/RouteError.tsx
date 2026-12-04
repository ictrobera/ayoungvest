import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useRouteError } from 'react-router';

import { errorReporting } from '@/features/error-reporting/error-reporting';
import { ErrorState } from '@/shared/components/states/ErrorState';

// Route error (PM0.3-S06/S08), e.g. a lazy page chunk failing to load while offline. Retry reloads
// the page, so a failed chunk is fetched again. A code error is reported (D-602; a 404 isn't).
export function RouteError() {
  const { t } = useTranslation();
  const error = useRouteError();
  useEffect(() => errorReporting.report(error, 'route'), [error]);
  return (
    <main id="main" className="mx-auto max-w-xl px-4 py-12 text-center">
      <h1 className="text-2xl font-semibold">{t('common:routeError.title')}</h1>
      <ErrorState error={error} onRetry={() => window.location.reload()} />
    </main>
  );
}
