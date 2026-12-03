import type { AdminSetting, SettingValues } from '@ayoungvest/shared';
import { useTranslation } from 'react-i18next';

import { useSettings } from '../api';
import { BannerEditor } from '../components/BannerEditor';
import {
  LegalVersionsCard,
  RecheckDaysCard,
  ScamLinkCard,
  UrgentReasonsCard,
} from '../components/SettingForms';
import { SettingsTabs } from '../components/SettingsTabs';

import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';

// Admin → Settings (PP1.13-S05a; ADM-01, TRS-06; D-574, D-582): every platform setting in its own
// card. Changes ask for the password again (10 minutes) and are recorded in the audit log. Each
// card is keyed by when the setting last changed, so a saved value shows as the form's new start.

const SKELETON = 'list';
const DEFAULT = 'default';
const BANNER = 'site.announcementBanner';
const URGENT = 'moderation.urgentReasons';
const SCAM = 'support.scamGuidanceUrl';
const RECHECK = 'opportunities.recheckDays';
const LEGAL = 'legal.currentVersions';

export function SettingsPage() {
  const { t } = useTranslation('admin');
  const query = useSettings();

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <PageMeta title={t('settings.title')} />
      <SettingsTabs />
      <h1 className="text-2xl font-semibold tracking-tight">{t('settings.title')}</h1>
      <p className="text-muted-foreground">{t('settings.intro')}</p>
      <QueryBoundary query={query} skeleton={SKELETON}>
        {({ settings, reportingTz }) => {
          const byKey = new Map(settings.map((s) => [s.key, s]));
          const value = <K extends keyof SettingValues>(key: K) =>
            byKey.get(key)?.value as SettingValues[K];
          const version = (key: AdminSetting['key']) => byKey.get(key)?.updatedAt ?? DEFAULT;
          const banner = value(BANNER);
          const urgent = value(URGENT);
          const scam = value(SCAM);
          const recheck = value(RECHECK);
          const legal = value(LEGAL);
          return (
            <div className="flex flex-col gap-4">
              <BannerEditor key={version(BANNER)} banner={banner} tz={reportingTz} />
              <UrgentReasonsCard key={version(URGENT)} value={urgent} />
              <ScamLinkCard key={version(SCAM)} value={scam} />
              <RecheckDaysCard key={version(RECHECK)} value={recheck} />
              <LegalVersionsCard versions={legal} />
            </div>
          );
        }}
      </QueryBoundary>
    </section>
  );
}
