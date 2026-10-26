import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useRegisterSW } from 'virtual:pwa-register/react';

import { showToast } from '@/shared/ui/toast';

// Registers the service worker and offers updates (PM0.3-S09, D-205): when a new version is ready,
// a toast says "A new version of AyoungVest is available." with "Reload" and "Later". Nothing reloads
// without the user choosing Reload. Mounted only where a service worker is allowed (sw-policy.ts).
export default function ReloadPrompt() {
  const { t } = useTranslation();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  useEffect(() => {
    if (!needRefresh) return;
    void showToast((toast) =>
      toast(t('common:pwa.updateAvailable'), {
        id: 'pwa-update',
        duration: Number.POSITIVE_INFINITY,
        action: { label: t('common:pwa.reload'), onClick: () => void updateServiceWorker(true) },
        cancel: { label: t('common:pwa.later'), onClick: () => setNeedRefresh(false) },
      }),
    );
  }, [needRefresh, setNeedRefresh, t, updateServiceWorker]);

  return null;
}
