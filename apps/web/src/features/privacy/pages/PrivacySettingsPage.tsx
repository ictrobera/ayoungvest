import type { ConsentDto, PrivacySettingsDto } from '@ayoungvest/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { setPrivacySettings } from '../api';
import { useConsents, usePrivacySettings } from '../hooks';

import { ROUTES } from '@/app/routes';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';
import { buttonVariants } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';
import { Switch } from '@/shared/ui/switch';
import { showToast } from '@/shared/ui/toast';

// Settings → Privacy (PP1.12-S07a; A-7, LEG-01; D-556): "Show me in people search" and "Show me in
// suggestions" (saved at once), what the person agreed to with dates, and withdrawing the hosting
// consent, which means deleting the account (the Delete account page records it).

const KIND_LABEL: Record<ConsentDto['kind'], string> = {
  terms: 'legal:title.terms',
  privacy: 'legal:title.privacy',
  code_of_conduct: 'legal:title.conduct',
  data_hosting: 'privacy:settings.dataHosting',
};
const SWITCHES = [
  { field: 'showInPeopleSearch', id: 'privacy-search', label: 'searchLabel', hint: 'searchHint' },
  {
    field: 'showInSuggestions',
    id: 'privacy-suggestions',
    label: 'suggestionsLabel',
    hint: 'suggestionsHint',
  },
] as const;

function Switches({ settings }: { settings: PrivacySettingsDto }) {
  const { t } = useTranslation(['privacy', 'errors']);
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: setPrivacySettings,
    onSuccess: (data) => {
      queryClient.setQueryData(keys.privacy.settings(), data);
      void showToast((toast) => toast.success(t('settings.saved')));
    },
    onError: (error) => {
      const { key, values } = errorMessage(error);
      void showToast((toast) => toast.error(t(key, values ?? {})));
    },
  });
  return (
    <div className="flex flex-col gap-3">
      {settings.processingRestricted && (
        <p className="rounded-md border p-3">{t('settings.restricted')}</p>
      )}
      {SWITCHES.map((s) => (
        <div key={s.id} className="flex flex-col gap-1 rounded-md border p-3">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <Label htmlFor={s.id}>{t(`settings.${s.label}`)}</Label>
            <Switch
              id={s.id}
              checked={settings[s.field]}
              disabled={save.isPending}
              aria-describedby={`${s.id}-hint`}
              onCheckedChange={(next) => save.mutate({ [s.field]: next })}
            />
          </div>
          <p id={`${s.id}-hint`} className="text-sm text-muted-foreground">
            {t(`settings.${s.hint}`)}
          </p>
        </div>
      ))}
    </div>
  );
}

function Consents({ consents }: { consents: ConsentDto[] }) {
  const { t } = useTranslation(['privacy', 'legal']);
  const { formatDate } = useFormat();
  return (
    <ul className="flex flex-col divide-y rounded-md border">
      {consents.map((c) => (
        <li key={`${c.kind}-${c.grantedAt}`} className="flex flex-col gap-1 px-4 py-3">
          <span className="font-medium">{t(KIND_LABEL[c.kind])}</span>
          <span className="text-sm text-muted-foreground">
            {c.documentVersion &&
              `${t('settings.consentVersion', { version: c.documentVersion })} · `}
            {t('settings.consentGranted', { date: formatDate(new Date(c.grantedAt)) })}
            {c.withdrawnAt &&
              ` · ${t('settings.consentWithdrawn', { date: formatDate(new Date(c.withdrawnAt)) })}`}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function PrivacySettingsPage() {
  const { t } = useTranslation('privacy');
  const settings = usePrivacySettings();
  const consents = useConsents();
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-6 py-6">
      <PageMeta title={t('settings.title')} />
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t('settings.title')}</h1>
        <p className="text-muted-foreground">{t('settings.intro')}</p>
      </div>
      <QueryBoundary query={settings}>{(data) => <Switches settings={data} />}</QueryBoundary>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{t('settings.consentsTitle')}</h2>
        <QueryBoundary query={consents}>{(data) => <Consents consents={data} />}</QueryBoundary>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{t('settings.withdrawTitle')}</h2>
        <p>{t('settings.withdrawText')}</p>
        <Link to={ROUTES.deleteAccount} className={buttonVariants({ className: 'self-start' })}>
          {t('settings.withdrawButton')}
        </Link>
      </section>
    </section>
  );
}
