import type { ModerationAction } from '@ayoungvest/shared';

// What each action does (PP1.11-S01b; TRS-04, D-c, D-d), and what overturning it on appeal undoes
// (D-e). Content effects set `moderationStatus`; account effects set the user's status. The
// services (S04, S05) apply them; nothing here touches the database.

export type Effect =
  | { kind: 'none' }
  | { kind: 'content'; status: 'visible' | 'hidden' | 'removed' }
  | { kind: 'notice' }
  | { kind: 'account'; status: 'active' | 'suspended' | 'banned' };

export const EFFECTS: Readonly<Record<ModerationAction, Effect>> = Object.freeze({
  dismiss: { kind: 'none' },
  hide_content: { kind: 'content', status: 'hidden' },
  remove_content: { kind: 'content', status: 'removed' },
  restore_content: { kind: 'content', status: 'visible' },
  warn_user: { kind: 'notice' },
  suspend_user: { kind: 'account', status: 'suspended' },
  unsuspend_user: { kind: 'account', status: 'active' },
  ban_user: { kind: 'account', status: 'banned' },
  // The listing change itself is P1.10's (D-477); the action only records it on the case.
  close_listing: { kind: 'none' },
  archive_listing: { kind: 'none' },
  mark_checked: { kind: 'none' },
});

/**
 * The effect of overturning an action on appeal: content back to visible, the account back to
 * active, a warning no longer counted (`notice`: the services mark it reversed). Null for actions
 * that can't be appealed.
 */
export function reverseEffect(action: ModerationAction): Effect | null {
  switch (action) {
    case 'hide_content':
    case 'remove_content':
      return { kind: 'content', status: 'visible' };
    case 'suspend_user':
    case 'ban_user':
      return { kind: 'account', status: 'active' };
    case 'warn_user':
      return { kind: 'notice' };
    default:
      return null;
  }
}
