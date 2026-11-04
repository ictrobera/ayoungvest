// Settings sections (PP1.1-S13, D-247). Later phases add theirs (P1.3 preferences, P1.12 privacy,
// P2.2 notifications); only built sections are listed, never greyed-out ones (no dead buttons).

export type SettingsSection = {
  id: string;
  labelKey: string;
  descriptionKey: string;
  path: string;
};

export const SETTINGS_SECTIONS: readonly SettingsSection[] = [
  {
    id: 'account',
    labelKey: 'common:settings.accountSection',
    descriptionKey: 'common:settings.accountDescription',
    path: '/settings/account',
  },
];
