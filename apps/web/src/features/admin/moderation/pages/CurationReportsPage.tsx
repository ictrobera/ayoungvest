import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { CurationTabs } from '../../curation/components/CurationTabs';
import { CaseList } from '../components/CaseList';
import { StatusSwitch } from '../components/StatusSwitch';

import { PageMeta } from '@/shared/components/PageMeta';

// /admin/opportunities/reports (PP1.11-S08a; OPP-07; D-499): the curation queue, reports about
// listings, for curators and admins next to the listings.

const CURATION = 'curation';
const RESOLVED = 'resolved';
const OPEN = 'open';

export function CurationReportsPage() {
  const { t } = useTranslation('admin');
  const [params, setParams] = useSearchParams();
  const status = params.get('status') === RESOLVED ? RESOLVED : OPEN;
  return (
    <section className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <PageMeta title={t('admin:curation.reportsTitle')} />
      <CurationTabs />
      <h1 className="text-2xl font-semibold tracking-tight">{t('admin:curation.reportsTitle')}</h1>
      <p className="text-muted-foreground">{t('admin:curation.reportsIntro')}</p>
      <StatusSwitch value={status} onChange={(value) => setParams({ status: value })} />
      <CaseList queue={CURATION} status={status} />
    </section>
  );
}
