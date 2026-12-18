import type { PrismaClient } from './prisma.js';

// Connection facts for the read-only smoke check on MySQL (D-386, PP1.14-Y3, D-656). On Yegara
// the database is on the same machine (D-653), so the check asks for a local connection where
// PostgreSQL asks for SSL.

const LOCAL = new Set(['localhost', '127.0.0.1', '::1']);

/** Whether `USER()` (`login@client-host`, as the server sees it) comes from this machine. */
export const isLocalClient = (user: string) => LOCAL.has(user.split('@').at(-1) ?? '');

/** The login in use and whether the server sees it coming from this machine. */
export async function connectionFacts(prisma: PrismaClient) {
  const [row] = await prisma.$queryRaw<{ login: string; client: string }[]>`
    SELECT CURRENT_USER() AS login, USER() AS client`;
  const role = (row?.login ?? '').split('@')[0] ?? '';
  return { role, ssl: false, local: isLocalClient(row?.client ?? '') };
}

/**
 * True when audit rows can be neither changed nor deleted (D-251): on MySQL the triggers refuse
 * both for every login (D-651). Tried on a scratch row inside a transaction that is always rolled
 * back, so nothing is kept even where the triggers are missing.
 */
export async function auditRowsProtected(prisma: PrismaClient): Promise<boolean> {
  const rolledBack = new Error('roll back');
  let refused = 0;
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO audit_events (id, seq, actor_role, action, target_type, target_id, metadata,
          created_at, prev_hash, hash)
        VALUES ('smoke-check', -1, 'system', 'smoke.check', 'smoke', 'smoke', JSON_OBJECT(),
          NOW(3), '', '')`;
      // MySQL keeps the transaction open after a refused statement.
      for (const attempt of [
        () => tx.$executeRaw`UPDATE audit_events SET reason = 'x' WHERE id = 'smoke-check'`,
        () => tx.$executeRaw`DELETE FROM audit_events WHERE id = 'smoke-check'`,
      ]) {
        await attempt().then(
          () => undefined,
          () => refused++,
        );
      }
      throw rolledBack;
    });
  } catch (error) {
    if (error !== rolledBack) throw error;
  }
  return refused === 2;
}
