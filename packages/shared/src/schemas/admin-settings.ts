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
] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

const https = z
  .string()
  .trim()
  .max(500)
  .url('INVALID_URL')
  .refine((u) => u.startsWith('https://'), 'HTTPS_REQUIRED');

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
} as const;

export type SettingValues = {
  'legal.currentVersions': Record<string, string>;
  'opportunities.recheckDays': number;
  'moderation.urgentReasons': (typeof REPORT_REASONS)[number][];
  'support.scamGuidanceUrl': string | null;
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
