import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useSession } from '../useSession';

import { ResendVerificationButton } from './ResendVerificationButton';

// The one prompt for every social action while the email isn't confirmed (PP1.5-S05, ACC-03,
// your P1.5 decision): instead of the buttons, "Verify your email to continue" and a resend
// button. Later phases wrap post, comment, like, message and publish the same way.

export function VerifyEmailPrompt({ children }: { children: ReactNode }) {
  // Common strings: always loaded, so the prompt reads right on the first render.
  const { t } = useTranslation(['common']);
  const user = useSession().data?.user;
  if (!user || user.emailVerified) return <>{children}</>;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">{t('common:verifyToContinue')}</p>
      <ResendVerificationButton email={user.email} />
    </div>
  );
}
