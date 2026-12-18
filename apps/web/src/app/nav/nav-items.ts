import {
  ArrowRightIcon,
  BellIcon,
  CompassIcon,
  FileTextIcon,
  FlaskConicalIcon,
  FolderKanbanIcon,
  GraduationCapIcon,
  HandshakeIcon,
  HouseIcon,
  LogInIcon,
  MessageSquareIcon,
  SettingsIcon,
  TrophyIcon,
  UserPlusIcon,
  UserRoundIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';

import { LATER_ROUTES, ROUTES } from '../routes';

// The single source of nav items (PM0.3-S05, UI-01/UI-02). A later phase adds a nav item by adding
// one entry here; items of later releases stay hidden (P2.1 replaces release gating with flags).

export type Release = 'R1' | 'R2' | 'R3';
export type Placement = 'side' | 'bottom' | 'top' | 'more' | 'publicHeader' | 'footer' | 'landing';

export type NavItem = {
  id: string;
  /** Translation key, e.g. `common:nav.home`. */
  labelKey: string;
  path: string;
  icon: LucideIcon;
  release: Release;
  placements: readonly Placement[];
  /** Declared but not shown, with the reason (founder decisions, D-197). */
  disabled?: string;
};

export const CURRENT_RELEASE: Release = 'R1';

/** The bottom tab bar holds the `bottom` items plus the More tab: never more than 5 (UI-02). */
export const MAX_BOTTOM_TABS = 5;

const RELEASE_ORDER: Record<Release, number> = { R1: 1, R2: 2, R3: 3 };
const SIGN_UP_SWITCH = 'until the sign-up switch after legal v1 (D-229, D-245, D-640)';
const AFTER_LEGAL_REVIEW = 'until the page passes legal review (M0.4)';
const LEGAL_PAGES = {
  terms: ROUTES.legalTerms,
  privacy: ROUTES.legalPrivacy,
  conduct: ROUTES.legalConduct,
  ip: ROUTES.legalIp,
};

const item = (
  id: string,
  icon: LucideIcon,
  path: string,
  release: Release,
  placements: readonly Placement[],
  extra: { labelKey?: string; disabled?: string } = {},
): NavItem => ({ id, labelKey: `common:nav.${id}`, path, icon, release, placements, ...extra });

// Order within a placement is the order below (UI-01 order for the side nav). "Marketplace" must
// never imply buying or selling investments before legal review (D-197).
export const NAV_ITEMS: readonly NavItem[] = [
  item('home', HouseIcon, ROUTES.home, 'R1', ['side', 'bottom']),
  item('network', UsersIcon, ROUTES.network, 'R1', ['side', 'bottom']),
  item('marketplace', FolderKanbanIcon, ROUTES.projects, 'R1', ['side', 'bottom']),
  item('opportunities', CompassIcon, ROUTES.opportunities, 'R1', ['side', 'bottom']),
  item('messages', MessageSquareIcon, LATER_ROUTES.messages, 'R2', ['side', 'more']),
  item('notifications', BellIcon, ROUTES.notifications, 'R1', ['side', 'top']),
  item('profile', UserRoundIcon, ROUTES.profile, 'R1', ['side', 'more']),
  item('settings', SettingsIcon, ROUTES.settings, 'R1', ['more']),
  item('mentors', GraduationCapIcon, LATER_ROUTES.mentors, 'R2', ['side', 'more']),
  item('lab', FlaskConicalIcon, LATER_ROUTES.lab, 'R3', ['side', 'more']),
  item('challenges', TrophyIcon, LATER_ROUTES.challenges, 'R3', ['side', 'more']),
  item('mentor', HandshakeIcon, LATER_ROUTES.mentor, 'R3', ['side', 'more']),
  // Sign in is shown before sign-up opens, so existing accounts (the team, admins) can get in (D-680).
  item('signIn', LogInIcon, ROUTES.signIn, 'R1', ['publicHeader']),
  item('signUp', UserPlusIcon, ROUTES.signUp, 'R1', ['publicHeader'], { disabled: SIGN_UP_SWITCH }),
  // The landing page's main call to action (PM0.4-S52, D-217): leads to sign-up, hidden until it's live.
  item('startBuilding', ArrowRightIcon, ROUTES.signUp, 'R1', ['landing'], {
    labelKey: 'common:landing.startBuilding',
    disabled: SIGN_UP_SWITCH,
  }),
  ...Object.entries(LEGAL_PAGES).map(([page, path]) =>
    item(`legal-${page}`, FileTextIcon, path, 'R1', ['footer'], {
      labelKey: `legal:footer.${page}`,
      disabled: AFTER_LEGAL_REVIEW,
    }),
  ),
];

/** Items shown in `placement` for `release`: released and not disabled, in declaration order. */
export function visibleNavItems(
  placement: Placement,
  release: Release = CURRENT_RELEASE,
  items: readonly NavItem[] = NAV_ITEMS,
): NavItem[] {
  return items.filter(
    (entry) =>
      entry.placements.includes(placement) &&
      !entry.disabled &&
      RELEASE_ORDER[entry.release] <= RELEASE_ORDER[release],
  );
}
