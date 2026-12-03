import type { ActiveBanner, BannerLanguage } from '@ayoungvest/shared';
import { useQuery } from '@tanstack/react-query';

import { apiFetch } from '@/shared/api/client';
import { keys } from '@/shared/api/keys';

// The announcement banner (PP1.13-S05b; D-559, D-576): the one shown to this viewer in their
// language, and a member's dismissal (kept on the server, so it holds on every device).

const BANNER_LANGUAGES: readonly string[] = ['en', 'am', 'om'];
const STALE_MS = 5 * 60_000;

/** The page's language as the API takes it; the pseudo-locale and anything else ask for English. */
export const bannerLanguage = (language: string | undefined): BannerLanguage =>
  language && BANNER_LANGUAGES.includes(language) ? (language as BannerLanguage) : 'en';

export const getBanner = (lang: BannerLanguage) =>
  apiFetch<ActiveBanner | null>(`/banner?lang=${lang}`);

export const dismissBanner = (id: string) =>
  apiFetch<void>(`/me/banner-dismissals/${encodeURIComponent(id)}`, { method: 'POST' });

/** Asked again when the language or the signed-in member changes. */
export function useBanner(lang: BannerLanguage, viewer: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.banner.current(lang, viewer),
    queryFn: () => getBanner(lang),
    staleTime: STALE_MS,
    enabled,
  });
}
