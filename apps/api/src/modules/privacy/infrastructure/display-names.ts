import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';

// Other people in an export appear only by the display name the person saw (PP1.12-S02; D-g): the
// live profile name of an active account, never an email or a private field. Anyone deleted,
// banned or without a profile is null ("Former member" in the export's README, S04).

export async function displayNames(
  prisma: PrismaClient,
  ids: Iterable<string>,
): Promise<Map<string, string | null>> {
  const wanted = [...new Set(ids)];
  const names = new Map<string, string | null>(wanted.map((id) => [id, null]));
  if (wanted.length === 0) return names;
  const rows = await prisma.profile.findMany({
    where: { userId: { in: wanted }, deletedAt: null, user: { status: 'active' } },
    select: { userId: true, displayName: true },
  });
  for (const row of rows) names.set(row.userId, row.displayName);
  return names;
}

/** A date for the export: ISO 8601 text, or null. */
export const iso = (value: Date | null | undefined): string | null =>
  value ? value.toISOString() : null;
