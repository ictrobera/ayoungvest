import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useResendVerification } from '../hooks';

import { errorMessage } from '@/shared/api/error-messages';
import { Button } from '@/shared/ui/button';

// "Resend verification email" (PP1.1-S10, D-244). The answer never says whether the email has an
// account; the button rests for 60 seconds after each use.

const REST_MS = 60_000;

export function ResendVerificationButton({ email }: { email: string }) {
  const { t } = useTranslation(['auth', 'errors']);
  const resend = useResendVerification();
  const [resting, setResting] = useState(false);

  useEffect(() => {
    if (!resting) return;
    const timer = setTimeout(() => setResting(false), REST_MS);
    return () => clearTimeout(timer);
  }, [resting]);

  const result = resend.isSuccess
    ? t('auth:resend.sent')
    : resend.isError
      ? (() => {
          const { key, values } = errorMessage(resend.error);
          return t(key, values ?? {});
        })()
      : null;

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        type="button"
        variant="outline"
        disabled={resting || resend.isPending}
        onClick={() => {
          setResting(true);
          resend.mutate(email);
        }}
      >
        {t('auth:resend.button')}
      </Button>
      <p role="status" className="text-sm text-muted-foreground">
        {result}
      </p>
    </div>
  );
}
