import { expect } from 'vitest';

import type { Container } from '../../src/container.js';

// Test helper (PP1.2-S01, plan "Integration"): every staff mutation test checks its audit entry.
export async function expectAudited(
  container: Container,
  action: string,
  targetId: string,
  expected: { reason?: string; actorId?: string | null; metadata?: Record<string, unknown> } = {},
): Promise<void> {
  const rows = await container.prisma.auditEvent.findMany({
    where: { action, targetId },
    orderBy: { seq: 'desc' },
  });
  expect(rows, `expected an audit entry ${action} for ${targetId}`).not.toHaveLength(0);
  const row = rows[0]!;
  if (expected.reason !== undefined) expect(row.reason).toBe(expected.reason);
  if (expected.actorId !== undefined) expect(row.actorId).toBe(expected.actorId);
  if (expected.metadata !== undefined) expect(row.metadata).toMatchObject(expected.metadata);
}
