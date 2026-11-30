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
  {
    // Saved on the server, so they follow the member to every device (PP1.3-S12).
    id: 'preferences',
    labelKey: 'common:settings.preferencesSection',
    descriptionKey: 'common:settings.preferencesDescription',
    path: '/settings/preferences',
  },
  {
    // Re-run the wizard with the saved values; completion stays as it is (PP1.3-S10, T9).
    id: 'onboarding',
    labelKey: 'common:settings.onboardingSection',
    descriptionKey: 'common:settings.onboardingDescription',
    path: '/onboarding',
  },
  {
    // People I blocked, with Unblock (PP1.5-S08, TRS-02).
    id: 'blocked',
    labelKey: 'common:settings.blockedSection',
    descriptionKey: 'common:settings.blockedDescription',
    path: '/settings/blocked',
  },
  {
    // What I reported in the last 90 days (PP1.11-S07a, D-473).
    id: 'reports',
    labelKey: 'moderation:myReports.title',
    descriptionKey: 'moderation:myReports.description',
    path: '/settings/reports',
  },
  {
    // The two switches, consents and their dates (PP1.12-S07a).
    id: 'privacy',
    labelKey: 'common:settings.privacySection',
    descriptionKey: 'common:settings.privacyDescription',
    path: '/settings/privacy',
  },
  {
    id: 'export',
    labelKey: 'common:settings.exportSection',
    descriptionKey: 'common:settings.exportDescription',
    path: '/settings/data-export',
  },
  {
    id: 'requests',
    labelKey: 'common:settings.requestsSection',
    descriptionKey: 'common:settings.requestsDescription',
    path: '/settings/data-requests',
  },
  {
    // Delete the account, with the email confirmation and 7 days to cancel (PP1.12-S06a).
    id: 'delete',
    labelKey: 'common:settings.deleteSection',
    descriptionKey: 'common:settings.deleteDescription',
    path: '/settings/delete-account',
  },
];
