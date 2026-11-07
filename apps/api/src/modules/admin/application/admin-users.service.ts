import type { Actor } from '../../../shared/application/actor.js';
import { ConflictError, NotFoundError } from '../../../shared/application/errors.js';
import type { TransactionRunner } from '../../../shared/application/ports.js';
import type { AuditService } from '../../audit/index.js';

import type {
  AdminUserQuery,
  AdminUserRow,
  PlatformRole,
  UserCursor,
  UserMatch,
  UserRoleRepository,
  UserSearch,
} from './ports.js';

// Admin user search and role management (PP1.2-S02, ADM-01, TRS-06). Every role change is audited
// in its own transaction, after the audit head lock, so concurrent changes are serialized and the
// last-admin check can't race (D-251, plan T4).

export type AdminUserView = {
  id: string;
  email: string | null;
  displayName: string | null;
  roles: PlatformRole[];
  status: AdminUserRow['status'];
  emailVerified: boolean;
  createdAt: string;
};

export type AdminUserDetailView = AdminUserView & {
  lastActiveAt: string | null;
  counts: { auditActionsOnUser: number; auditActionsByUser: number };
};

const ROLE_ORDER: readonly PlatformRole[] = ['member', 'curator', 'moderator', 'admin'];
const STAFF: readonly PlatformRole[] = ['curator', 'moderator', 'admin'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Adds `member`, removes duplicates and sorts (member, curator, moderator, admin). */
export const normalizeRoles = (roles: readonly PlatformRole[]): PlatformRole[] =>
  ROLE_ORDER.filter((role) => role === 'member' || roles.includes(role));

const isAdmin = (actor: Actor) => actor.roles.includes('admin');

export class AdminUsersService {
  constructor(
    private readonly deps: {
      users: AdminUserQuery;
      roles: UserRoleRepository;
      audit: AuditService;
      tx: TransactionRunner;
    },
  ) {}

  async search(
    viewer: Actor,
    query: { q?: string | undefined } & Omit<UserSearch, 'match'>,
    after: UserCursor | undefined,
    limit: number,
  ): Promise<{ items: AdminUserView[]; next: UserCursor | null }> {
    const search: UserSearch = { role: query.role, status: query.status };
    if (query.q) search.match = this.matchFor(viewer, query.q);
    const rows = await this.deps.users.search(search, after, limit + 1);
    const pageRows = rows.slice(0, limit);
    const last = pageRows.at(-1);
    return {
      items: pageRows.map((row) => this.view(viewer, row)),
      next: rows.length > limit && last ? { createdAt: last.createdAt, id: last.id } : null,
    };
  }

  async detail(viewer: Actor, id: string): Promise<AdminUserDetailView> {
    const row = await this.deps.users.findById(id);
    if (!row) throw new NotFoundError();
    const counts = await this.deps.audit.countsForUser(id);
    return {
      ...this.view(viewer, row),
      lastActiveAt: row.lastActiveAt?.toISOString() ?? null,
      counts: { auditActionsOnUser: counts.onUser, auditActionsByUser: counts.byUser },
    };
  }

  /** Sets the roles (always with `member`); audited with the reason and before/after roles. */
  async setRoles(
    actor: Actor | 'system',
    userId: string,
    requested: readonly PlatformRole[],
    reason: string,
  ): Promise<{ id: string; roles: PlatformRole[]; changed: boolean }> {
    return this.deps.tx.run(async (tx) => {
      await this.deps.audit.lockForWrite(tx);
      const target = await this.deps.users.findById(userId, tx);
      if (!target) throw new NotFoundError();
      const before = normalizeRoles(target.roles);
      const after = normalizeRoles(requested);
      // Same roles again: nothing to change or audit (D-252 A-7).
      if (before.join() === after.join()) return { id: userId, roles: before, changed: false };

      const added = after.filter((role) => !before.includes(role));
      const eligible = target.status === 'active' && target.emailVerifiedAt !== null;
      if (added.some((role) => STAFF.includes(role)) && !eligible) {
        throw new ConflictError('USER_NOT_ELIGIBLE');
      }
      if (before.includes('admin') && !after.includes('admin')) {
        if ((await this.deps.roles.countOtherActiveAdmins(tx, userId)) === 0) {
          throw new ConflictError('LAST_ADMIN');
        }
      }
      await this.deps.roles.replace(tx, userId, after);
      await this.deps.audit.record(tx, {
        actor,
        action: 'user.roles.set',
        targetType: 'user',
        targetId: userId,
        reason,
        metadata: { before, after },
      });
      return { id: userId, roles: after, changed: true };
    });
  }

  /** The first admin (T7, D-e): promotes an existing verified, active account; audited as system. */
  async bootstrapAdmin(email: string): Promise<{ id: string }> {
    const user = await this.deps.users.findByEmail(email.trim().toLowerCase());
    if (!user) throw new NotFoundError();
    if (user.roles.includes('admin')) throw new ConflictError('ALREADY_ADMIN');
    if (user.status !== 'active' || user.emailVerifiedAt === null) {
      throw new ConflictError('USER_NOT_ELIGIBLE');
    }
    await this.setRoles('system', user.id, [...user.roles, 'admin'], 'bootstrap first admin');
    return { id: user.id };
  }

  /** Moderators never match by email (D-252): "@" queries search names only for them. */
  private matchFor(viewer: Actor, q: string): UserMatch {
    if (UUID.test(q)) return { kind: 'id', value: q.toLowerCase() };
    if (q.includes('@') && isAdmin(viewer)) return { kind: 'email', value: q.toLowerCase() };
    return { kind: 'name', value: q };
  }

  /** Emails are shown to admins only (D-252). */
  private view(viewer: Actor, row: AdminUserRow): AdminUserView {
    return {
      id: row.id,
      email: isAdmin(viewer) ? row.email : null,
      displayName: row.displayName,
      roles: normalizeRoles(row.roles),
      status: row.status,
      emailVerified: row.emailVerifiedAt !== null,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
