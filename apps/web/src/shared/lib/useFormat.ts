import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import {
  formatDate,
  formatMonth,
  formatNumber,
  formatRelative,
  formatTime,
  type CalendarSystem,
  type Translate,
} from './format';

import { useSession } from '@/features/auth/useSession';
import { PSEUDO_LOCALE } from '@/shared/i18n/languages';

/**
 * The formatters bound to the current language and calendar (PM0.3-S04). The calendar comes from the
 * signed-in user's setting; there's no chooser before P1.3, so it's Gregorian until then (D-204).
 */
export function useFormat() {
  const { t, i18n } = useTranslation();
  const session = useSession();
  const calendar: CalendarSystem =
    session.data?.user?.calendar === 'ethiopian' ? 'ethiopian' : 'gregorian';
  const language = i18n.resolvedLanguage ?? 'en';
  const locale = language === PSEUDO_LOCALE ? 'en' : language;

  return useMemo(() => {
    const translate: Translate = (key, values) => t(key, values ?? {});
    return {
      calendar,
      formatDate: (date: Date, style?: 'short' | 'medium' | 'long') =>
        formatDate(date, { locale, calendar, t: translate, ...(style ? { style } : {}) }),
      formatMonth: (value: string) => formatMonth(value, { locale, calendar, t: translate }),
      formatTime: (date: Date) => formatTime(date, { locale }),
      formatNumber: (value: number, options: Intl.NumberFormatOptions = {}) =>
        formatNumber(value, { locale, ...options }),
      formatRelative: (date: Date, now?: Date) =>
        formatRelative(date, { locale, calendar, t: translate, ...(now ? { now } : {}) }),
    };
  }, [calendar, locale, t]);
}
