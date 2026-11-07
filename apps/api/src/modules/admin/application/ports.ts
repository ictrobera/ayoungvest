import type { Tx } from '../../../shared/application/ports.js';

// Ports of the admin module (PP1.2-S02).

export type PlatformRole = 'member' | 'curator' | 'moderator' | 'admin';
export type UserStatus = 'active' | 'suspended' | 'banned' | 'pending_deletion' | 'deleted';

export type AdminUserRow = {
  id: string;
  email: string;
  displayName: string | null;
  roles: PlatformRole[];
  status: UserStatus;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  lastActiveAt: Date | null;
};

/** How `q` is matched (A-5): an exact id, an email prefix, or part of a display name. */
export type UserMatch = { kind: 'id' | 'email' | 'name'; value: string };

export type UserSearch = {
  match?: UserMatch | undefined;
  role?: PlatformRole | undefined;
  status?: UserStatus | undefined;
};

export type UserCursor = { createdAt: Date; id: string };

export interface AdminUserQuery {
  /** Newest first (created_at, id), after the cursor when given. */
  search(search: UserSearch, after: UserCursor | undefined, limit: number): Promise<AdminUserRow[]>;
  findById(id: string, tx?: Tx): Promise<AdminUserRow | null>;
  findByEmail(emailNormalized: string): Promise<AdminUserRow | null>;
}

export interface UserRoleRepository {
  /** Replaces the user's roles with exactly `roles`. */
  replace(tx: Tx, userId: string, roles: readonly PlatformRole[]): Promise<void>;
  /** Active admins other than `exceptUserId`. */
  countOtherActiveAdmins(tx: Tx, exceptUserId: string): Promise<number>;
}
