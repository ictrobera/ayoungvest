import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Page } from '@playwright/test';

// Seeded browser-test accounts (PP1.1-S10, D-244; created by apps/api/test/e2e-seed.ts). The
// password is a test value for the local test database only.
export const E2E_PASSWORD = process.env.E2E_PASSWORD ?? 'e2e correct horse battery';

export const E2E_EMAIL = {
  member: 'e2e-member@example.com',
  admin: 'e2e-admin@example.com',
  unverified: 'e2e-unverified@example.com',
  lockout: 'e2e-lockout@example.com',
  reset: 'e2e-reset@example.com',
  settings: 'e2e-settings@example.com',
  roles: 'e2e-roles@example.com',
  moderator: 'e2e-moderator@example.com',
  profile: 'e2e-profile@example.com',
  preferences: 'e2e-preferences@example.com',
  editProfile: 'e2e-edit-profile@example.com',
  notifications: 'e2e-notifications@example.com',
  connectA: 'e2e-connect-a@example.com',
  connectB: 'e2e-connect-b@example.com',
  networkA: 'e2e-network-a@example.com',
  networkB: 'e2e-network-b@example.com',
  cofoundSeeker: 'e2e-cofound-seeker@example.com',
  cofounder: 'e2e-cofounder@example.com',
  picks: 'e2e-picks@example.com',
  onboarding: 'e2e-onboarding@example.com',
  onboardingSkip: 'e2e-onboarding-skip@example.com',
  l10n: 'e2e-l10n@example.com',
} as const;

const authDir = resolve(dirname(fileURLToPath(import.meta.url)), '../.auth');
export const STORAGE_STATE = {
  member: resolve(authDir, 'member.json'),
  admin: resolve(authDir, 'admin.json'),
} as const;

/** Gives the page the saved member or admin session (a visitor gets nothing). */
export async function signInAs(page: Page, as: 'visitor' | 'member' | 'admin') {
  if (as === 'visitor') return;
  const state = JSON.parse(readFileSync(STORAGE_STATE[as], 'utf8')) as {
    cookies: Parameters<ReturnType<Page['context']>['addCookies']>[0];
  };
  await page.context().addCookies(state.cookies);
}

/** Opens `path` as a visitor, or signed in with the saved member or admin session. */
export async function openAs(page: Page, as: 'visitor' | 'member' | 'admin', path: string) {
  await signInAs(page, as);
  await page.goto(path);
}
