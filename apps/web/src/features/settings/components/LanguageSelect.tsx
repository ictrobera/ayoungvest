import type { SettingsPatch } from '@ayoungvest/shared';
import { useTranslation } from 'react-i18next';

import { useSaveSettings } from '../preferences';

import { useSession } from '@/features/auth/useSession';
import { chooseLanguage } from '@/shared/i18n';
import { isEnabledLanguage, LANGUAGES } from '@/shared/i18n/languages';
import { useOpenAfterMount } from '@/shared/lib/use-open-after-mount';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

// The real language select (PM0.3-S03), a lazy chunk since M0.3 bundle follow-up: LanguageSwitcher shows a
// light stand-in until the user opens it. Disabled languages are listed as "coming soon" (D-194).
export default function LanguageSelect({
  labelId,
  current,
  openOnMount,
}: {
  labelId: string;
  current: string;
  openOnMount: boolean;
}) {
  const { t } = useTranslation(['common', 'vocab']);
  const { triggerRef, open, setOpen } = useOpenAfterMount<HTMLButtonElement>(openOnMount);
  const signedIn = Boolean(useSession().data?.user);
  const save = useSaveSettings();
  const choose = (code: string) => {
    void chooseLanguage(code);
    // Signed in: the language follows the member to other devices (PP1.3-S12, L10N-01).
    if (signedIn && isEnabledLanguage(code)) {
      save.mutate({ locale: code as NonNullable<SettingsPatch['locale']> });
    }
  };
  return (
    <Select value={current} open={open} onOpenChange={setOpen} onValueChange={choose}>
      <SelectTrigger ref={triggerRef} aria-labelledby={labelId} className="min-w-32 sm:min-w-44">
        <SelectValue />
      </SelectTrigger>
      {/* Opened straight from the stand-in, this trigger never had focus, so return it explicitly. */}
      <SelectContent
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          triggerRef.current?.focus();
        }}
      >
        {LANGUAGES.map(({ code, enabled }) => (
          <SelectItem key={code} value={code} disabled={!enabled}>
            <span lang={code}>{t(`vocab:language.${code}`)}</span>
            {!enabled && (
              <span className="ml-2 text-xs text-muted-foreground">
                {t('common:language.comingSoon')}
              </span>
            )}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
