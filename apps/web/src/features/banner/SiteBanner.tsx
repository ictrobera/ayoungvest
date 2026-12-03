import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { bannerLanguage, dismissBanner, useBanner } from './api';
import { readDismissed, rememberDismissed } from './dismissed';

import { useSession } from '@/features/auth/useSession';
import { isApiError } from '@/shared/api/api-error';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { BannerView } from '@/shared/components/BannerView';
import { showToast } from '@/shared/ui/toast';

// The announcement banner in the public and app layouts (PP1.13-S05b; D-559, D-576, D-584). Info
// banners can be dismissed: the browser always remembers it, and for a signed-in member the server
// does too, so it stays dismissed on every device. Signed in, a banner dismissed in this browser
// before signing in is sent to the server quietly. Warning banners stay until they end.

const VISITOR = 'visitor';
const NOT_FOUND = 404;

export function SiteBanner() {
  const { t, i18n } = useTranslation('errors');
  const queryClient = useQueryClient();
  const session = useSession();
  const userId = session.data?.user?.id ?? null;
  const lang = bannerLanguage(i18n.resolvedLanguage ?? i18n.language);
  const { data: banner } = useBanner(lang, userId ?? VISITOR, !session.isPending);
  const [dismissed, setDismissed] = useState<string | null>(readDismissed);
  const syncedRef = useRef<string | null>(null);

  const hidden = Boolean(banner?.dismissible && dismissed === banner.id);

  useEffect(() => {
    if (!banner || !hidden || !userId || syncedRef.current === banner.id) return;
    syncedRef.current = banner.id;
    dismissBanner(banner.id).catch(() => {
      // Best effort: it stays hidden in this browser and is sent again on the next visit.
      syncedRef.current = null;
    });
  }, [banner, hidden, userId]);

  if (!banner || hidden) return null;

  const dismiss = async () => {
    setDismissed(banner.id);
    rememberDismissed(banner.id);
    if (!userId) return;
    syncedRef.current = banner.id;
    try {
      await dismissBanner(banner.id);
    } catch (error) {
      if (isApiError(error) && error.status === NOT_FOUND) {
        // Replaced or ended meanwhile: show whatever is current now.
        void queryClient.invalidateQueries({ queryKey: keys.banner.all() });
        return;
      }
      setDismissed(null);
      syncedRef.current = null;
      const { key, values } = errorMessage(error);
      void showToast((toast) => toast.error(t(key, values ?? {})));
    }
  };

  return (
    <BannerView
      text={banner.text}
      lang={banner.lang}
      level={banner.level}
      linkUrl={banner.linkUrl}
      onDismiss={banner.dismissible ? () => void dismiss() : undefined}
    />
  );
}
