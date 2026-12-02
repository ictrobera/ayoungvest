import type { ActiveBanner, BannerLanguage } from '@ayoungvest/shared';

import type { Actor } from '../../../shared/application/actor.js';
import { ConflictError, NotFoundError } from '../../../shared/application/errors.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { bannerFor } from '../domain/banner.js';

import type { SettingsService } from './settings.service.js';

// The announcement banner for everyone (PP1.13-S03b; D-559, D-576): the `site.announcementBanner`
// setting as the viewer sees it now, without info banners the signed-in member dismissed. Visitors
// keep their dismissals in the browser (S05).

export interface BannerDismissals {
  has(userId: string, bannerId: string): Promise<boolean>;
  /** Records the dismissal and removes the member's rows for earlier banners (D-576 answer 3). */
  dismiss(userId: string, bannerId: string, at: Date): Promise<void>;
  forUser(userId: string): Promise<{ bannerId: string; dismissedAt: Date }[]>;
}

export class BannerService {
  constructor(
    private readonly deps: {
      settings: Pick<SettingsService, 'get'>;
      dismissals: BannerDismissals;
      clock: Clock;
    },
  ) {}

  async current(actor: Actor, lang: BannerLanguage): Promise<ActiveBanner | null> {
    const banner = await this.shown(actor, lang);
    if (!banner?.dismissible || !actor.userId) return banner;
    return (await this.deps.dismissals.has(actor.userId, banner.id)) ? null : banner;
  }

  /** Only the info banner shown to this member now can be dismissed; again is fine. */
  async dismiss(actor: Actor & { userId: string }, bannerId: string): Promise<void> {
    const banner = await this.shown(actor, 'en');
    if (banner?.id !== bannerId) throw new NotFoundError('BANNER_NOT_FOUND');
    if (!banner.dismissible) throw new ConflictError('BANNER_NOT_DISMISSIBLE');
    await this.deps.dismissals.dismiss(actor.userId, bannerId, this.deps.clock.now());
  }

  private async shown(actor: Actor, lang: BannerLanguage) {
    return bannerFor(await this.deps.settings.get('site.announcementBanner'), {
      signedIn: actor.userId !== null,
      lang,
      now: this.deps.clock.now(),
    });
  }
}
