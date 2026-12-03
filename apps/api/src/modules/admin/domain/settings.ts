import { settingValueSchemas, type SettingKey, type SettingValues } from '@ayoungvest/shared';

import { prepareBanner } from './banner.js';

// The platform settings registry (PP1.13-S03a; ADM-01; D-559 A-6, D-574): the value schemas come
// from the shared contract; here are the defaults, which keys admins may change, and parsing.

export type EditableSettingKey = keyof typeof settingValueSchemas;

export const SETTING_DEFAULTS: { [K in EditableSettingKey]: SettingValues[K] } = {
  'opportunities.recheckDays': 30,
  'moderation.urgentReasons': ['scam_fraud'],
  'support.scamGuidanceUrl': null,
  'site.announcementBanner': null,
};

/** `legal.currentVersions` follows the legal documents; every other key is editable. */
export const isEditable = (key: SettingKey): key is EditableSettingKey =>
  key in settingValueSchemas;

/** The parsed value, or the problems with it (codes for the 422 details). */
export function parseSetting<K extends EditableSettingKey>(
  key: K,
  value: unknown,
): { ok: true; value: SettingValues[K] } | { ok: false; problems: string[] } {
  const result = settingValueSchemas[key].safeParse(value);
  return result.success
    ? { ok: true, value: result.data as SettingValues[K] }
    : { ok: false, problems: result.error.issues.map((i) => i.message) };
}

/**
 * After parsing a change, with the value before it: rules that need the time or earlier value
 * (PP1.13-S03b: the banner's ID and end time). Other keys pass through.
 */
export function prepareSetting<K extends EditableSettingKey>(
  key: K,
  before: SettingValues[K],
  value: SettingValues[K],
  ctx: { now: Date; newId: () => string },
): { ok: true; value: SettingValues[K] } | { ok: false; problems: string[] } {
  if (key !== 'site.announcementBanner') return { ok: true, value };
  type Banner = SettingValues['site.announcementBanner'];
  return prepareBanner(before as Banner, value as Banner, ctx) as
    { ok: true; value: SettingValues[K] } | { ok: false; problems: string[] };
}
