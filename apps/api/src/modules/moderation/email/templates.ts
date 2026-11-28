import { defineEmailTemplate } from '../../../shared/infrastructure/email/templates.js';

// The owner's essential emails (PP1.11-S04c; TRS-05; D-482): sent whatever the notification
// preferences, with the reason category in plain words, the Code of Conduct and a sign-in link to
// the appeal page. Restores are in-app only. A suspension or ban carries a single-use appeal link
// that works signed out (S05a, D-484).

const template = (key: string, restricted = false) =>
  defineEmailTemplate({
    id: `moderation.${key}`,
    subjectKey: `moderation.${key}.subject`,
    paragraphKeys: [
      `moderation.${key}.intro`,
      `moderation.${key}.rules`,
      `moderation.${key}.appeal`,
    ],
    action: { labelKey: `moderation.${key}.action`, urlVar: 'appealUrl' },
    recipient: 'verified',
    // A suspended or banned account still gets its own notice (S05a, D-484).
    ...(restricted ? { allowedAccountStates: ['suspended'] as const } : {}),
  });

export const MODERATION_EMAILS = {
  hide_content: 'moderation.contentHidden',
  auto_hide: 'moderation.contentAutoHidden',
  remove_content: 'moderation.contentRemoved',
  warn_user: 'moderation.warning',
  suspend_user: 'moderation.accountSuspended',
  ban_user: 'moderation.accountBanned',
} as const;

/** The appeal decision (S06b, D-493): the outcome and the reason group, no button. */
const decision = (key: string, paragraphs: string[]) =>
  defineEmailTemplate({
    id: `moderation.${key}`,
    subjectKey: `moderation.${key}.subject`,
    paragraphKeys: paragraphs.map((p) => `moderation.${key}.${p}`),
    recipient: 'verified',
    allowedAccountStates: ['suspended'],
  });

export const moderationEmailTemplates = [
  decision('appealUpheld', ['intro', 'rules']),
  decision('appealOverturned', ['intro']),
  decision('appealOverturnedProjects', ['intro', 'projects']),
  template('contentHidden'),
  template('contentAutoHidden'),
  template('contentRemoved'),
  template('warning'),
  template('accountSuspended', true),
  template('accountBanned', true),
];
