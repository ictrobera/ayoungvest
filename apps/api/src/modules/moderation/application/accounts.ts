import type { Tx } from '../../../shared/application/ports.js';

// Account restrictions (PP1.11-S05a; TRS-04; D-484, D-485, A-7). A suspension or ban sets the
// account's status, ends its sessions and hides its content from others, marked "hidden by the
// account restriction" so lifting it restores only what it hid. Each module hides its own content
// through a hook registered at start (profile, posts, comments, updates; on a ban also owned
// projects without other members); identity registers the session revoker. Content the person
// deleted stays deleted.

export type RestrictionKind = 'suspend' | 'ban';

export interface AccountContentHook {
  hide(tx: Tx, userId: string, kind: RestrictionKind): Promise<void>;
  restore(tx: Tx, userId: string): Promise<void>;
}

const hooks = new Map<string, AccountContentHook>();
let revokeSessions: ((tx: Tx, userId: string) => Promise<void>) | null = null;

/** Registering a name again replaces it (the API and the worker both register). */
export function registerAccountContent(name: string, hook: AccountContentHook): void {
  hooks.set(name, hook);
}

export function registerSessionRevoker(revoke: (tx: Tx, userId: string) => Promise<void>): void {
  revokeSessions = revoke;
}

export type AccountStatus = 'active' | 'suspended' | 'banned' | 'pending_deletion' | 'deleted';

export interface AccountRepository {
  status(userId: string): Promise<AccountStatus | null>;
  set(
    tx: Tx,
    userId: string,
    status: 'active' | 'suspended' | 'banned',
    until: Date | null,
  ): Promise<void>;
}

export class AccountEffects {
  constructor(private readonly accounts: AccountRepository) {}

  status(userId: string) {
    return this.accounts.status(userId);
  }

  async restrict(tx: Tx, userId: string, kind: RestrictionKind, until: Date | null) {
    await this.accounts.set(tx, userId, kind === 'ban' ? 'banned' : 'suspended', until);
    if (!revokeSessions) throw new Error('No session revoker registered');
    await revokeSessions(tx, userId);
    for (const hook of hooks.values()) await hook.hide(tx, userId, kind);
  }

  /** Back to active (unsuspend, or the suspension ended), with what the restriction hid. */
  async lift(tx: Tx, userId: string, setActive: boolean) {
    if (setActive) await this.accounts.set(tx, userId, 'active', null);
    for (const hook of hooks.values()) await hook.restore(tx, userId);
  }
}
