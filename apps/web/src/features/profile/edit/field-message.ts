import { useTranslation } from 'react-i18next';

// Field error codes from the shared profile schema or the server (PP1.3-S13): REQUIRED, TOO_LONG,
// URL_INVALID and `limit:<list>:<max>`. Unknown codes get the general validation message.

const LIMIT = /^limit:\w+:(\d+)$/;

export function useFieldMessage() {
  const { t } = useTranslation(['profile', 'errors']);
  return (code: string) => {
    const limit = LIMIT.exec(code);
    if (limit) return t('profile:edit.errors.limit', { count: Number(limit[1]) });
    return t(`profile:edit.errors.${code}`, { defaultValue: t('errors:VALIDATION_FAILED') });
  };
}
