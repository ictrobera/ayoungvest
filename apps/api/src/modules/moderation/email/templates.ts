import { defineEmailTemplate } from '../../../shared/infrastructure/email/templates.js';

// The owner's essential emails (PP1.11-S04c; TRS-05; D-482): sent whatever the notification
// preferences, with the reason category in plain words, the Code of Conduct and a sign-in link to
// the appeal page. Restores are in-app only.

const template = (key: string) =>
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
  });

export const MODERATION_EMAILS = {
  hide_content: 'moderation.contentHidden',
  auto_hide: 'moderation.contentAutoHidden',
  remove_content: 'moderation.contentRemoved',
  warn_user: 'moderation.warning',
} as const;

export const moderationEmailTemplates = [
  template('contentHidden'),
  template('contentAutoHidden'),
  template('contentRemoved'),
  template('warning'),
];
