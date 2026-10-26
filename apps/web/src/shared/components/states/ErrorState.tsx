import { Loader2Icon, TriangleAlertIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { shortReference } from './request-reference';

import { isApiError, NetworkError } from '@/shared/api/api-error';
import { errorMessage } from '@/shared/api/error-messages';
import { Button } from '@/shared/ui/button';

/**
 * Something failed (PM0.3-S08, UI-03): the translated message for the error (S07), a 44 px retry,
 * and a short reference users can quote (D-202). Announced as an alert.
 */
export function ErrorState({
  error,
  onRetry,
  retrying = false,
}: {
  error: unknown;
  onRetry?: () => void;
  /** True while the retry runs: the button is disabled, so it can't send a second request. */
  retrying?: boolean;
}) {
  const { t } = useTranslation(['common', 'errors']);
  const offline = error instanceof NetworkError && navigator.onLine === false;
  const message = offline ? { key: 'errors:OFFLINE' } : errorMessage(error);
  const requestId = isApiError(error) ? error.requestId : undefined;

  return (
    <div
      role="alert"
      className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-12 text-center"
    >
      <TriangleAlertIcon className="size-10 text-muted-foreground" />
      <p>{t(message.key, message.values ?? {})}</p>
      {onRetry && (
        <Button variant="outline" className="h-11" onClick={onRetry} disabled={retrying}>
          {retrying && <Loader2Icon className="animate-spin motion-reduce:animate-none" />}
          {t('common:actions.retry')}
        </Button>
      )}
      {requestId && (
        <p className="text-xs text-muted-foreground">
          {t('common:states.reference', { id: shortReference(requestId) })}
        </p>
      )}
    </div>
  );
}
