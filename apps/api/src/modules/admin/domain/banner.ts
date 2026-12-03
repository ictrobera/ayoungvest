import type { ActiveBanner, AnnouncementBanner, BannerLanguage } from '@ayoungvest/shared';

// The announcement banner (PP1.13-S03b; D-559, D-576): shown in [startsAt, endsAt) to its
// audience, in the viewer's language or English; only info banners can be dismissed.

type Content = Omit<AnnouncementBanner, 'id'>;
const contentOf = (b: Content) => JSON.stringify([b.texts, b.level, b.linkUrl]);

/**
 * Before a banner is saved (D-576 answers 2 and 6): an end time already passed is refused; the
 * banner keeps its ID while its text, level and link stay the same (so moving the times or the
 * audience doesn't bring it back for members who dismissed it), and gets a new one otherwise.
 */
export function prepareBanner(
  before: AnnouncementBanner | null,
  value: AnnouncementBanner | null,
  ctx: { now: Date; newId: () => string },
): { ok: true; value: AnnouncementBanner | null } | { ok: false; problems: string[] } {
  if (value === null) return { ok: true, value: null };
  if (new Date(value.endsAt) <= ctx.now) return { ok: false, problems: ['ENDS_IN_PAST'] };
  const { texts, level, linkUrl, startsAt, endsAt, audience } = value; // an `id` sent is ignored
  const content = { texts, level, linkUrl, startsAt, endsAt, audience };
  const id = before && contentOf(before) === contentOf(content) ? before.id : ctx.newId();
  return { ok: true, value: { id, ...content } };
}

/** The banner as this viewer sees it now, or null. */
export function bannerFor(
  banner: AnnouncementBanner | null,
  viewer: { signedIn: boolean; lang: BannerLanguage; now: Date },
): ActiveBanner | null {
  if (!banner) return null;
  const now = viewer.now.getTime();
  if (now < Date.parse(banner.startsAt) || now >= Date.parse(banner.endsAt)) return null;
  if (banner.audience === 'signed_in' && !viewer.signedIn) return null;
  const lang = banner.texts[viewer.lang] ? viewer.lang : 'en';
  return {
    id: banner.id,
    text: banner.texts[lang] ?? banner.texts.en,
    lang,
    level: banner.level,
    linkUrl: banner.linkUrl,
    endsAt: banner.endsAt,
    dismissible: banner.level === 'info',
  };
}
