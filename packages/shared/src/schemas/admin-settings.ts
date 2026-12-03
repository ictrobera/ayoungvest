import { z } from 'zod';

import { REPORT_REASONS } from '../vocab/moderation.js';

// Platform settings (PP1.13-S03a; ADM-01, TRS-06; D-559 A-6, D-574). Each key has its own value
// schema; admins change them after re-entering their password, and every change is audited with
// the old and new values. `legal.currentVersions` is read-only: it follows the legal documents.

export const SETTING_KEYS = [
  'legal.currentVersions',
  'opportunities.recheckDays',
  'moderation.urgentReasons',
  'support.scamGuidanceUrl',
  'site.announcementBanner',
] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

const https = z
  .string()
  .trim()
  .max(500)
  .url('INVALID_URL')
  .refine((u) => u.startsWith('https://'), 'HTTPS_REQUIRED');

// The announcement banner (PP1.13-S03b; D-559, D-576): one at a time, shown in [startsAt, endsAt).
// Texts are plain, on one line; English is required. The server assigns `id` (D-576 answer 2).
export const BANNER_LANGUAGES = ['en', 'am', 'om'] as const;
export type BannerLanguage = (typeof BANNER_LANGUAGES)[number];
export const BANNER_TEXT_MAX = 300;

const bannerText = z
  .string()
  .trim()
  .min(1, 'REQUIRED')
  .max(BANNER_TEXT_MAX, 'TOO_LONG')
  .refine((t) => !/[\p{Cc}\u2028\u2029]/u.test(t), 'PLAIN_TEXT_ONLY');
const instant = z.iso.datetime({ offset: true }).transform((t) => new Date(t).toISOString());

const bannerSchema = z
  .object({
    id: z.string().max(100).optional(), // set by the server; a value sent by an admin is replaced
    texts: z.object({ en: bannerText, am: bannerText.optional(), om: bannerText.optional() }),
    level: z.enum(['info', 'warning']),
    linkUrl: https.nullish().transform((u) => u ?? null),
    startsAt: instant,
    endsAt: instant,
    audience: z.enum(['everyone', 'signed_in']),
  })
  .refine((b) => b.endsAt > b.startsAt, { message: 'ENDS_BEFORE_START', path: ['endsAt'] });

export type AnnouncementBanner = Omit<z.output<typeof bannerSchema>, 'id'> & { id: string };

/** The value schemas of the keys admins can change. */
export const settingValueSchemas = {
  /** Days before a listing is due for a recheck (used by P2.7). */
  'opportunities.recheckDays': z.number().int().min(7).max(180),
  /** Report reasons that make a case urgent; scam or fraud always does (TRS-03, A-6). */
  'moderation.urgentReasons': z
    .array(z.enum(REPORT_REASONS))
    .refine((r) => r.includes('scam_fraud'), 'SCAM_FRAUD_REQUIRED')
    .transform((r) => REPORT_REASONS.filter((reason) => r.includes(reason))),
  /** Where members read about scams; none until set. */
  'support.scamGuidanceUrl': https.nullable(),
  /** The announcement banner, or none. */
  'site.announcementBanner': bannerSchema.nullable(),
} as const;

export type SettingValues = {
  'legal.currentVersions': Record<string, string>;
  'opportunities.recheckDays': number;
  'moderation.urgentReasons': (typeof REPORT_REASONS)[number][];
  'support.scamGuidanceUrl': string | null;
  'site.announcementBanner': AnnouncementBanner | null;
};

export const settingKeyParamsSchema = z.object({ key: z.enum(SETTING_KEYS) });
export const updateSettingRequestSchema = z
  .object({ value: z.unknown() })
  .refine((b) => b.value !== undefined, { message: 'REQUIRED', path: ['value'] });

export type AdminSetting = {
  key: SettingKey;
  value: unknown;
  readOnly: boolean;
  /** When an admin last changed it; null while it has its default value. */
  updatedAt: string | null;
};

/** `GET /admin/settings`: every key, and the zone the banner editor shows times in (S05a). */
export type AdminSettingsResponse = { settings: AdminSetting[]; reportingTz: string };

/** `GET /banner` (public): the text in this language, or English. */
export const bannerQuerySchema = z.object({ lang: z.enum(BANNER_LANGUAGES).default('en') });
export const bannerIdParamsSchema = z.object({ bannerId: z.string().uuid('ID_INVALID') });

export type ActiveBanner = {
  id: string;
  text: string;
  /** The language of `text` (English when the requested one has no text). */
  lang: BannerLanguage;
  level: 'info' | 'warning';
  linkUrl: string | null;
  endsAt: string;
  /** Info banners can be dismissed; warning banners stay until they end. */
  dismissible: boolean;
};

// The read-only runtime limits (PP1.13-S03b; D-559 A-7, D-574 answer 5, D-576 answer 5): codes,
// values, units and source phase only; the descriptions are in the web app's locale files (S05).
export const RUNTIME_LIMIT_GROUPS = [
  'rateLimits',
  'caps',
  'expiries',
  'gracePeriods',
  'retention',
  'windows',
  'switches',
] as const;
export type RuntimeLimit = {
  /** The env name (`TEAM_CAP`) or `rateLimit.<policy>`. */
  code: string;
  group: (typeof RUNTIME_LIMIT_GROUPS)[number];
  value: number | boolean;
  unit: 'count' | 'requests' | 'seconds' | 'hours' | 'days' | 'months' | 'switch';
  /** Rate limits: what is counted, and over how long. */
  per?: 'ip' | 'user' | 'email' | 'token';
  windowSeconds?: number;
  /** The phase that introduced it, e.g. `P1.7`. */
  source: string;
};
