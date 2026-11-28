import type { ModerationQueue } from '@ayoungvest/shared';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { CaseList } from '../components/CaseList';
import { ModerationTabs } from '../components/ModerationTabs';
import { StatusSwitch } from '../components/StatusSwitch';

import { useSession } from '@/features/auth/useSession';
import { PageMeta } from '@/shared/components/PageMeta';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';

// /admin/moderation (PP1.11-S08a, D-499): moderators and admins work the Moderation queue; admins
// also the Admin queue (items of moderators and admins). The queue and Open/Closed live in the URL.
// Curators have their Reports tab in the Opportunities section.

const MODERATION = 'moderation';
const ADMIN = 'admin';
const RESOLVED = 'resolved';
const OPEN = 'open';
const QUEUE = 'queue';
const STATUS = 'status';

export function ModerationQueuePage() {
  const { t } = useTranslation('admin');
  const roles = useSession().data?.user?.roles ?? [];
  const [params, setParams] = useSearchParams();
  const isAdmin = roles.includes(ADMIN);
  const queue: ModerationQueue = isAdmin && params.get(QUEUE) === ADMIN ? ADMIN : MODERATION;
  const status = params.get(STATUS) === RESOLVED ? RESOLVED : OPEN;
  const set = (name: string, value: string) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set(name, value);
      return next;
    });

  return (
    <section className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <PageMeta title={t('admin:moderation.title')} />
      <ModerationTabs />
      <h1 className="text-2xl font-semibold tracking-tight">{t('admin:moderation.title')}</h1>
      <p className="text-muted-foreground">{t('admin:moderation.intro')}</p>
      <StatusSwitch value={status} onChange={(value) => set(STATUS, value)} />
      {isAdmin ? (
        // Each queue in its own tab panel (the tabs point at their panels).
        <Tabs value={queue} onValueChange={(value) => set(QUEUE, value)}>
          <TabsList>
            <TabsTrigger value={MODERATION}>{t('admin:moderation.queues.moderation')}</TabsTrigger>
            <TabsTrigger value={ADMIN}>{t('admin:moderation.queues.admin')}</TabsTrigger>
          </TabsList>
          {([MODERATION, ADMIN] as const).map((q) => (
            <TabsContent key={q} value={q} className="mt-3">
              <CaseList queue={q} status={status} />
            </TabsContent>
          ))}
        </Tabs>
      ) : (
        <CaseList queue={MODERATION} status={status} />
      )}
    </section>
  );
}
