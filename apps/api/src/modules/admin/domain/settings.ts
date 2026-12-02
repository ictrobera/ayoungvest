import { settingValueSchemas, type SettingKey, type SettingValues } from '@ayoungvest/shared';

// The platform settings registry (PP1.13-S03a; ADM-01; D-559 A-6, D-574): the value schemas come
// from the shared contract; here are the defaults, which keys admins may change, and parsing.

export type EditableSettingKey = keyof typeof settingValueSchemas;

export const SETTING_DEFAULTS: { [K in EditableSettingKey]: SettingValues[K] } = {
  'opportunities.recheckDays': 30,
  'moderation.urgentReasons': ['scam_fraud'],
  'support.scamGuidanceUrl': null,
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
