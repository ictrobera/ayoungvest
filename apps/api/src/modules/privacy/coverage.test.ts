import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import type { Container } from '../../container.js';
import { registerPrivacyHooks } from '../privacy-hooks.js';

import { claimedModels, orderedErasers } from './application/deletion-plan.registry.js';
import { RETAINED_MODELS } from './retained-models.js';

// The personal-data coverage guard (PP1.12-S01, T2; D-517): every Prisma model that refers to a
// person — a relation to User or Profile, or a column holding an account ID — is claimed by an
// eraser, kept on purpose (RETAINED_MODELS, with a reason) or, until S02, pending. Adding a table
// with personal data and no eraser fails here. Reads schema.prisma directly.

const SCHEMA = readFileSync(
  fileURLToPath(new URL('../../../prisma/schema.prisma', import.meta.url)),
  'utf8',
);
/** Columns that hold an account ID (String fields only; `hiddenBy` on content is an enum). */
const ACCOUNT_COLUMN =
  /^(userId|ownerId|targetOwnerId|subjectUserId|fromUserId|toUserId|mentionedUserId|(author|actor|reporter|requester|addressee|invitee|inviter|editor|curator|follower|blocker|blocked|uploader)Id|(invited|created|updated|decided|resolved|verified|lastChecked|pinned|uploaded|handled|applied)By)$/;

/** Every model with a user reference, from the schema. */
function personalModels(): string[] {
  const found: string[] = [];
  for (const match of SCHEMA.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
    const [, name, body] = match as unknown as [string, string, string];
    const personal = body.split('\n').some((line) => {
      const [field, type] = line.trim().split(/\s+/);
      if (!field || !type || field.startsWith('@') || field.startsWith('//')) return false;
      const base = type.replace(/[?[\]]/g, '');
      return (
        base === 'User' || base === 'Profile' || (base === 'String' && ACCOUNT_COLUMN.test(field))
      );
    });
    if (personal) found.push(name);
  }
  return found;
}

describe('personal-data coverage (PP1.12-S01)', () => {
  it('finds the models with personal data (guards the scan)', () => {
    const models = personalModels();
    expect(models).toEqual(
      expect.arrayContaining(['User', 'Profile', 'Post', 'Report', 'AuditEvent']),
    );
    expect(models).not.toContain('OutboxEvent');
  });

  it('every one is erased or retained with a reason (PP1.12-S02d2: nothing pending)', () => {
    registerPrivacyHooks({} as Container); // registering reads nothing from the container
    const claimed = claimedModels();
    const unmapped = personalModels().filter((m) => !claimed.has(m) && !(m in RETAINED_MODELS));
    expect(unmapped).toEqual([]);
  });

  it('lists only real models, none twice', () => {
    const models = new Set(personalModels());
    const listed = Object.keys(RETAINED_MODELS);
    expect(listed.filter((m) => !models.has(m))).toEqual([]);
    expect(new Set(listed).size).toBe(listed.length);
    registerPrivacyHooks({} as Container);
    const claimed = [...claimedModels()];
    expect(claimed.filter((m) => !models.has(m))).toEqual([]);
    expect(claimed.filter((m) => listed.includes(m))).toEqual([]);
    // Each model has one owner: no two erasers claim it.
    const all = orderedErasers().flatMap((e) => e.models);
    expect(all.filter((m, i) => all.indexOf(m) !== i)).toEqual([]);
  });
});
