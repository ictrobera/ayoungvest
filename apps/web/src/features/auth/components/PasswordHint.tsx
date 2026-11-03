import { useTranslation } from 'react-i18next';

import { useFormField } from '@/shared/ui/form';

// The password rule under a new-password field (PP1.1-S11, S12; D-245, D-246): "Use 10 to 128
// characters." and a live count. While the length error shows the same sentence, only the count
// stays, so the text isn't repeated. Must sit inside the field's FormItem.

export function PasswordHint({ value }: { value: string }) {
  const { t } = useTranslation(['auth']);
  const { error } = useFormField();
  const lengthError = error?.message === 'PASSWORD_LENGTH';
  return (
    <p className="text-sm text-muted-foreground">
      {!lengthError && <>{t('auth:signUp.passwordHint')} </>}
      <span aria-live="polite">{t('auth:signUp.passwordCount', { count: [...value].length })}</span>
    </p>
  );
}
