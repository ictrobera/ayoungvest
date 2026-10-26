import { WifiOffIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { queryClient } from '@/shared/api/query-client';
import { useOnlineStatus } from '@/shared/hooks/useOnlineStatus';
import { Button } from '@/shared/ui/button';

// Offline banner in every layout (PM0.3-S09, D-205): the approved offline message and "Try again",
// which re-runs the page's queries. It disappears by itself when the connection returns.
function retry(): void {
  void queryClient.refetchQueries({ type: 'active' });
}

export function OfflineNotice() {
  const { t } = useTranslation(['errors', 'common']);
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-center gap-3 border-b bg-muted px-4 py-2 text-sm"
    >
      <WifiOffIcon className="size-4 shrink-0" />
      <span>{t('errors:OFFLINE')}</span>
      <Button variant="outline" size="sm" className="h-11" onClick={retry}>
        {t('common:actions.retry')}
      </Button>
    </div>
  );
}
